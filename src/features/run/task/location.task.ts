import { devLog } from "@/src/utils/devLog";
import { addWarn, captureError, ERROR_PRIORITY } from "@/src/utils/sentryTools";
import type { LocationObject } from "expo-location";
import { getStepCountAsync } from "expo-sensors/build/Pedometer";
import * as TaskManager from "expo-task-manager";
import { LOCATION_TASK } from "../constants";
import { distanceAccumulator } from "../distance/DistanceAccumulator";
import {
    createEngineState,
    engineStep,
} from "../engine";
import type { EngineState, RawFix } from "../engine/types";
import {
    GPS_PIPELINE_VERSION,
    GPS_SHADOW_MODE,
    movementClassifier,
    outlierDetector,
} from "../filters";
import type { MovementState, OutlierResult } from "../filters/types";
import { paceCalculator } from "../pace/PaceCalculator";
import { joinedState } from "../store/joinedState";
import { StreamJoiner } from "../store/joiner";
import { SensorStore, sharedSensorStore } from "../store/sensorStore";
import { ensureTs, StepSample } from "../store/sensorTypes";
import { pressureAltitudeM } from "../utils/pressureAltitudeM";

const joiner = new StreamJoiner(sharedSensorStore, 3000);

// 스트림 중단 시 마지막 값 유지 한도 — 초과 시 스테일로 간주하고 null 보고
// (끊긴 워치의 심박이 러닝 끝까지 살아있는 값처럼 기록되는 것 방지)
const HEART_RATE_STALE_MS = 15_000;
const PRESSURE_STALE_MS = 60_000;
// 새 걸음 샘플 없이 이 시간이 지나야 "걸음 없음(0)"으로 본다. 그 전에는 "모름(null)".
// 페도미터는 수 초 간격으로 묶어 배달하므로, 샘플 사이의 빈틈을 정지로 읽으면
// 달리는 중에 정지 판정이 끼어든다. 정지했을 때는 iOS가 새 샘플을 보내지 않으므로
// 이 시간이 지나면 0으로 넘어가 정지 판정이 동작한다. (SA-1)
const STEP_SILENCE_MS = 4_000;

let lastAcceptedPressure: { pressure: number; timestamp: number } | null =
    null;
let lastAcceptedSteps: StepSample | null = null;
let lastAcceptedHeartRate: { bpm: number; timestamp: number } | null = null;

// v3 엔진 상태 (순수 — 태스크가 소유하고 매 픽스마다 교체)
let engineState: EngineState = createEngineState();

// 섀도 모드: v2 파이프라인 병행 실행 괴리 추적
let shadowSampleCount = 0;
let shadowWarned = false;

/**
 * 엔진에 넘길 구간 걸음 수.
 * - 새 샘플이 왔으면 직전 샘플과의 차이(0 이상)
 * - 새 샘플이 없고 마지막 샘플 뒤로 STEP_SILENCE_MS가 지났으면 0(걸음 없음)
 * - 그 밖에는 null(모름): 페도미터 배달 간격 사이이거나 데이터가 아예 없음
 */
export function engineStepDelta(
    current: StepSample | null,
    lastAccepted: StepSample | null,
    nowMs: number
): number | null {
    const isNew =
        current != null &&
        (lastAccepted == null || current.timestamp > lastAccepted.timestamp);
    if (isNew) {
        return Math.max(0, current.totalSteps - (lastAccepted?.totalSteps ?? 0));
    }
    if (lastAccepted == null) return null;
    return nowMs - lastAccepted.timestamp >= STEP_SILENCE_MS ? 0 : null;
}

function isFirstSample(sharedSensorStore: SensorStore) {
    return sharedSensorStore.locations.last() === undefined;
}

function reset() {
    lastAcceptedPressure = null;
    lastAcceptedSteps = null;
    lastAcceptedHeartRate = null;

    engineState = createEngineState();
    shadowSampleCount = 0;
    shadowWarned = false;

    // v2 필터 초기화 (플래그 전환/섀도 모드 대비)
    outlierDetector.reset();
    movementClassifier.reset();
    distanceAccumulator.reset();
    paceCalculator.reset();
}

/**
 * 섀도 모드: v3 활성 시 v2 필터 체인을 같은 픽스로 병행 실행해
 * 총거리 괴리를 관찰한다. 방출에는 절대 관여하지 않는다.
 */
function runShadowV2(
    loc: LocationObject,
    sanitizedSpeed: number | null,
    stepDiff: number,
    v3TotalM: number
) {
    try {
        const { latitude, longitude, accuracy } = loc.coords;
        const outlierResult = outlierDetector.detect({
            latitude,
            longitude,
            accuracy: accuracy ?? null,
            timestamp: loc.timestamp,
            speed: sanitizedSpeed,
            course: loc.coords.heading ?? null,
        });
        if (outlierResult.isOutlier) return;
        if (outlierResult.reanchored) {
            movementClassifier.reset();
            distanceAccumulator.reanchor({ latitude, longitude }, loc.timestamp);
        }
        const estimatedSpeed =
            sanitizedSpeed ?? outlierDetector.getAverageSpeed();
        const movementState = movementClassifier.classify(
            estimatedSpeed,
            { latitude, longitude },
            stepDiff > 0 ? stepDiff : null
        );
        distanceAccumulator.accumulate(
            { latitude, longitude },
            outlierResult.confidence ?? 0.5,
            movementState,
            loc.timestamp
        );

        shadowSampleCount++;
        if (shadowSampleCount % 30 === 0) {
            const v2TotalM = distanceAccumulator.getTotalDistance();
            const divergencePct =
                v3TotalM > 0
                    ? Math.abs(v2TotalM - v3TotalM) / v3TotalM * 100
                    : 0;
            devLog("[LOCATION:shadow] v2/v3 거리 비교", {
                v2TotalM: v2TotalM.toFixed(1),
                v3TotalM: v3TotalM.toFixed(1),
                divergencePct: divergencePct.toFixed(1),
            });
            if (!shadowWarned && v3TotalM > 500 && divergencePct > 10) {
                shadowWarned = true;
                addWarn("gps.shadow.divergence", {
                    v2TotalM: Math.round(v2TotalM),
                    v3TotalM: Math.round(v3TotalM),
                    divergencePct: Math.round(divergencePct),
                });
            }
        }
    } catch (e) {
        // 섀도는 관찰 전용 — 실패해도 본 파이프라인에 영향 없음
        devLog("[LOCATION:shadow] 실패", e);
    }
}

/** v3: 순수 엔진 파이프라인으로 픽스 1개 처리 */
async function processFixV3(loc: LocationObject): Promise<void> {
    const { latitude, longitude, accuracy, altitude } = loc.coords;
    const ts = ensureTs(loc.timestamp);

    // iOS는 무효 시 -1을 보고하므로 음수는 null 처리
    const sanitizedSpeed =
        loc.coords.speed != null && loc.coords.speed >= 0
            ? loc.coords.speed
            : null;
    const sanitizedCourse =
        loc.coords.heading != null && loc.coords.heading >= 0
            ? loc.coords.heading
            : null;

    // --- 조인 (스토어 push 없이 읽기만 — 거부 픽스가 스토어를 오염시키지 않도록)
    const joined = joiner.onNewLocation({
        latitude,
        longitude,
        accuracy: accuracy ?? null,
        altitude: altitude ?? null,
        altitudeAccuracy: loc.coords.altitudeAccuracy ?? null,
        speed: loc.coords.speed ?? null,
        course: loc.coords.heading ?? null,
        timestamp: ts,
    });

    // 압력 스테일 폴백 (커밋은 수용 이후)
    const effectivePressure =
        joined.pressure?.pressure ??
        (lastAcceptedPressure != null &&
        ts - lastAcceptedPressure.timestamp <= PRESSURE_STALE_MS
            ? lastAcceptedPressure.pressure
            : null);
    const blendedAltitude =
        pressureAltitudeM(effectivePressure ?? undefined, altitude) ??
        altitude ??
        null;

    // 스텝: RawRunData용은 v2 시맨틱 유지, 엔진용은 0(무스텝)/null(모름) 구분
    const stepDiff =
        joined.steps?.totalSteps != null
            ? joined.steps.totalSteps - (lastAcceptedSteps?.totalSteps ?? 0)
            : 0;
    const engineDeltaSteps = engineStepDelta(
        joined.steps ?? null,
        lastAcceptedSteps,
        ts
    );

    // --- 엔진 스텝
    const fix: RawFix = {
        timestampMs: ts,
        latitude,
        longitude,
        accuracyM: accuracy ?? null,
        speedMps: sanitizedSpeed,
        courseDeg: sanitizedCourse,
        altitudeM: blendedAltitude,
        deltaSteps: engineDeltaSteps,
    };
    const result = engineStep(engineState, fix);
    engineState = result.state;

    if (!result.snapshot) {
        devLog(`[LOCATION:v3] 이상치 제거: ${result.rejected}`, accuracy);
        return;
    }
    const snapshot = result.snapshot;
    if (result.reinitialized) {
        devLog("[LOCATION:v3] 재초기화", { latitude, longitude });
    }

    // --- 수용: 스토어/스테일 상태 커밋 (v2와 동일 시점·시맨틱)
    sharedSensorStore.pushLocation(loc);

    if (joined.pressure?.pressure != null) {
        lastAcceptedPressure = {
            pressure: joined.pressure.pressure,
            timestamp: joined.pressure.timestamp,
        };
    } else if (effectivePressure != null) {
        joined.pressure = {
            pressure: effectivePressure,
            timestamp: ts,
        };
    }

    if (joined.steps?.totalSteps != null) {
        lastAcceptedSteps = joined.steps;
    } else if (lastAcceptedSteps != null) {
        joined.steps = lastAcceptedSteps;
    }

    if (joined.heartRate?.bpm != null) {
        lastAcceptedHeartRate = {
            bpm: joined.heartRate.bpm,
            timestamp: joined.heartRate.timestamp,
        };
    } else if (
        lastAcceptedHeartRate != null &&
        ts - lastAcceptedHeartRate.timestamp <= HEART_RATE_STALE_MS
    ) {
        joined.heartRate = {
            bpm: lastAcceptedHeartRate.bpm,
            timestamp: ts,
        };
    }

    const last5sSteps = await getStepCountAsync(
        new Date(ts - 10000),
        new Date(ts - 5000)
    )
        .then((steps) => steps.steps)
        .catch(() => 0);

    if (__DEV__) {
        devLog("[LOCATION:v3]", {
            motion: snapshot.motionState,
            confidence: snapshot.confidence.toFixed(2),
            delta: snapshot.deltaDistanceM.toFixed(2),
            total: snapshot.totalDistanceM.toFixed(2),
            pace: snapshot.currentPaceSecPerKm?.toFixed(0) ?? "-",
        });
    }

    joinedState.push({
        timestamp: ts,
        // top-level lat/lng는 raw 유지 (코스 판정 계약 — KF 위치는 engine 메타에)
        latitude,
        longitude,
        altitude: blendedAltitude,
        pressure: joined.pressure?.pressure ?? null,
        steps: joined.steps
            ? {
                  totalSteps: joined.steps.totalSteps,
                  deltaSteps: stepDiff,
                  last5sSteps: last5sSteps,
                  timestamp: joined.steps.timestamp,
              }
            : null,
        distance: snapshot.deltaDistanceM,
        isRunning: null,
        bpm: joined.heartRate?.bpm ?? null,
        movementState: snapshot.motionState,
        confidence: snapshot.confidence,
        engine: snapshot,
        raw: {
            timestamp: ts,
            latitude,
            longitude,
            accuracy: accuracy ?? null,
            altitude: altitude ?? null,
            altitudeAccuracy: loc.coords.altitudeAccuracy ?? null,
            speed: loc.coords.speed ?? null,
            course: loc.coords.heading ?? null,
            pressure: joined.pressure?.pressure ?? null,
        },
    });

    if (__DEV__ && GPS_SHADOW_MODE) {
        runShadowV2(loc, sanitizedSpeed, stepDiff, snapshot.totalDistanceM);
    }
}

/** v2: 기존 필터 체인 (한 릴리즈 동안 플래그 전환 가능하게 유지) */
async function processFixV2(loc: LocationObject): Promise<void> {
    const { latitude, longitude, accuracy, altitude } = loc.coords;

    const sanitizedSpeed =
        loc.coords.speed != null && loc.coords.speed >= 0
            ? loc.coords.speed
            : null;

    const outlierResult: OutlierResult = outlierDetector.detect({
        latitude,
        longitude,
        accuracy: accuracy ?? null,
        timestamp: loc.timestamp,
        speed: sanitizedSpeed,
        course: loc.coords.heading ?? null,
    });

    if (outlierResult.isOutlier) {
        devLog(`[LOCATION:v2] 이상치 제거: ${outlierResult.reason}`, accuracy);
        return;
    }

    // 연속 거부 후 재앵커: 이전 위치와의 점프 거리를 누적하지 않도록
    // 거리/분류 상태도 새 위치 기준으로 재설정
    if (outlierResult.reanchored) {
        devLog("[LOCATION:v2] 재앵커", { latitude, longitude });
        movementClassifier.reset();
        distanceAccumulator.reanchor({ latitude, longitude }, loc.timestamp);
    }

    const filtered = { latitude, longitude };

    const sample = sharedSensorStore.pushLocation(loc);
    const joined = joiner.onNewLocation(sample);

    // 스텝 정보 미리 계산 (MovementClassifier에서 사용)
    const stepDiff =
        joined.steps?.totalSteps != null
            ? joined.steps.totalSteps - (lastAcceptedSteps?.totalSteps ?? 0)
            : 0;

    const confidence = outlierResult.confidence ?? 0.5;

    const estimatedSpeed = sanitizedSpeed ?? outlierDetector.getAverageSpeed();
    const movementState: MovementState = movementClassifier.classify(
        estimatedSpeed,
        { latitude: filtered.latitude, longitude: filtered.longitude },
        stepDiff > 0 ? stepDiff : null
    );

    const distanceResult = distanceAccumulator.accumulate(
        { latitude: filtered.latitude, longitude: filtered.longitude },
        confidence,
        movementState,
        loc.timestamp
    );

    const deltaDistance = distanceResult.delta;

    if (__DEV__) {
        devLog("[LOCATION:v2]", {
            movementState,
            confidence: confidence.toFixed(2),
            delta: deltaDistance.toFixed(2),
            rawDelta: distanceResult.rawDelta.toFixed(2),
            total: distanceResult.total.toFixed(2),
        });
    }

    if (joined.pressure?.pressure != null) {
        lastAcceptedPressure = {
            pressure: joined.pressure.pressure,
            timestamp: joined.pressure.timestamp,
        };
    } else if (
        lastAcceptedPressure != null &&
        joined.timestamp - lastAcceptedPressure.timestamp <= PRESSURE_STALE_MS
    ) {
        joined.pressure = {
            pressure: lastAcceptedPressure.pressure,
            timestamp: joined.timestamp,
        };
    }

    if (joined.steps?.totalSteps != null) {
        lastAcceptedSteps = joined.steps;
    } else if (lastAcceptedSteps != null) {
        joined.steps = lastAcceptedSteps;
    }

    if (joined.heartRate?.bpm != null) {
        lastAcceptedHeartRate = {
            bpm: joined.heartRate.bpm,
            timestamp: joined.heartRate.timestamp,
        };
    } else if (
        lastAcceptedHeartRate != null &&
        joined.timestamp - lastAcceptedHeartRate.timestamp <=
            HEART_RATE_STALE_MS
    ) {
        joined.heartRate = {
            bpm: lastAcceptedHeartRate.bpm,
            timestamp: joined.timestamp,
        };
    }

    // 압력 데이터 없어도 위치는 처리 (GPS 고도 사용)
    const pressureAltitude = pressureAltitudeM(
        joined.pressure?.pressure,
        joined.location.altitude
    );

    const last5sSteps = await getStepCountAsync(
        new Date(joined.timestamp - 10000),
        new Date(joined.timestamp - 5000)
    )
        .then((steps) => steps.steps)
        .catch(() => 0);

    joinedState.push({
        timestamp: joined.timestamp,
        latitude: filtered.latitude,
        longitude: filtered.longitude,
        altitude: pressureAltitude ?? joined.location.altitude ?? null,
        pressure: joined.pressure?.pressure ?? null,
        steps: joined.steps
            ? {
                  totalSteps: joined.steps.totalSteps,
                  deltaSteps: stepDiff,
                  last5sSteps: last5sSteps,
                  timestamp: joined.steps.timestamp,
              }
            : null,
        distance: deltaDistance,
        isRunning: null,
        bpm: joined.heartRate?.bpm ?? null,
        movementState,
        confidence,
        raw: {
            timestamp: joined.timestamp,
            latitude,
            longitude,
            accuracy,
            altitude,
            altitudeAccuracy: joined.location.altitudeAccuracy,
            speed: joined.location.speed,
            course: joined.location.course,
            pressure: joined.pressure?.pressure ?? null,
        },
    });
}

// CLError.locationUnknown(0): 잠깐 위치를 못 잡은 것. Core Location이 알아서 다시 잡으므로 보내지 않는다.
// expo-location 태스크는 이 오류도 거르지 않고 { code, message: NSError.description }로 넘긴다.
const CL_ERROR_LOCATION_UNKNOWN = 0;

export function isTransientLocationError(error: unknown): boolean {
    const { code, message } = (error ?? {}) as {
        code?: unknown;
        message?: unknown;
    };
    return (
        code === CL_ERROR_LOCATION_UNKNOWN &&
        typeof message === "string" &&
        message.includes("kCLErrorDomain")
    );
}

async function handleLocationBatch({
    data,
    error,
}: {
    data: unknown;
    error: unknown;
}) {
    if (error) {
        if (!isTransientLocationError(error)) {
            // 같은 오류가 위치 갱신마다 되풀이되므로 MEDIUM(시간당 3건)으로 묶는다.
            captureError(
                "location.task.error",
                error,
                { taskName: LOCATION_TASK },
                { "location.taskError": "true" },
                ERROR_PRIORITY.MEDIUM
            );
        }
        return;
    }
    const { locations } = (data ?? {}) as { locations?: LocationObject[] };
    if (!locations?.length) return;

    locations.sort((a, b) => a.timestamp - b.timestamp);

    if (isFirstSample(sharedSensorStore)) {
        devLog("[LOCATION] 첫 샘플");
        reset();
    }

    for (const loc of locations) {
        if (GPS_PIPELINE_VERSION === "v3") {
            await processFixV3(loc);
        } else {
            await processFixV2(loc);
        }
    }
}

// TaskManager는 async 핸들러를 직렬화하지 않으므로 인보케이션을 체인으로
// 직렬화한다. 동시 실행되면 공유 필터/스토어 상태가 중간에 오염된다.
let taskChain: Promise<void> = Promise.resolve();

TaskManager.defineTask(LOCATION_TASK, (body) => {
    const run = taskChain.then(() => handleLocationBatch(body));
    // 실패해도 다음 인보케이션은 계속 처리
    taskChain = run.catch(() => {});
    return run;
});
