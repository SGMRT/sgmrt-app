import { Telemetry } from "@/src/apis/types/run";
import { RawData } from "@/src/types/run";
import { SaveRunningProps } from "@/src/utils/runUtils";
import {
    queryWorkoutSamples,
    WorkoutEventType,
    type WorkoutProxyTyped as WorkoutProxy,
    type WorkoutRouteLocation,
} from "@kingstinct/react-native-healthkit";
import { computeElevationFromRoute, round } from "./utils";

export const GHOSTRUN_BUNDLE_ID = "com.sgmrt.ghostrunner";
/** 폰 러닝 저장 기준과 같다. 이보다 짧은 워치 러닝은 옮기지 않는다. */
export const MIN_IMPORT_DISTANCE_M = 500;
const QUERY_LIMIT = 50;
/** 이보다 느린 속도(m/s)는 서 있는 것으로 보고 페이스를 갱신하지 않는다 */
const MIN_MOVING_SPEED_MPS = 0.5;

export type WatchRun = SaveRunningProps & {
    workoutId: string;
    startedAt: Date;
};

interface PauseInterval {
    start: number;
    end: number;
}

/** 고스트러너 워치 앱이 건강 앱에 저장한 운동인가. 폰이 저장한 운동은 기기가 iPhone 이다. */
export function isFromGhostRunWatch(
    proxy: Pick<WorkoutProxy, "sourceRevision" | "device">
): boolean {
    return (
        proxy.sourceRevision?.source?.bundleIdentifier === GHOSTRUN_BUNDLE_ID &&
        proxy.device?.model === "Watch"
    );
}

/** 아직 옮기지 않은 워치 운동을 최근 것부터 찾는다. 거리·경로는 보지 않는다(`buildWatchRun` 이 본다). */
export async function findWatchWorkouts({
    excludeIds,
    since,
}: {
    excludeIds: readonly string[];
    since?: Date;
}): Promise<WorkoutProxy[]> {
    const proxies = await queryWorkoutSamples({
        limit: QUERY_LIMIT,
        ascending: false,
    });
    return proxies.filter(
        (p) =>
            isFromGhostRunWatch(p) &&
            !excludeIds.includes(p.uuid) &&
            (!since || p.startDate.getTime() >= since.getTime())
    );
}

/** 옮길 수 있는 운동인가(500m 이상, 경로 있음). 개수만 셀 때 쓴다. */
export async function isImportable(proxy: WorkoutProxy): Promise<boolean> {
    const [distance, routes] = await Promise.all([
        proxy
            .getStatistic("HKQuantityTypeIdentifierDistanceWalkingRunning", "m")
            .catch(() => undefined),
        proxy.getWorkoutRoutes(),
    ]);
    const distanceM = distance?.sumQuantity?.quantity ?? 0;
    return (
        distanceM >= MIN_IMPORT_DISTANCE_M &&
        routes.some((r) => r.locations.length >= 2)
    );
}

/**
 * 워치 운동 하나를 폰 러닝 저장 형식으로 바꾼다.
 * 500m 보다 짧거나 경로가 없으면 null 이다.
 *
 * 단위는 기기 지역 설정을 따르지 않도록 모두 명시한다(미국 지역이면 기본이 마일이다).
 */
export async function buildWatchRun(
    proxy: WorkoutProxy
): Promise<WatchRun | null> {
    const stat = (id: Parameters<WorkoutProxy["getStatistic"]>[0], unit: string) =>
        proxy.getStatistic(id, unit).catch(() => undefined);

    const [heartRate, distance, steps, energy, routes] = await Promise.all([
        stat("HKQuantityTypeIdentifierHeartRate", "count/min"),
        stat("HKQuantityTypeIdentifierDistanceWalkingRunning", "m"),
        stat("HKQuantityTypeIdentifierStepCount", "count"),
        stat("HKQuantityTypeIdentifierActiveEnergyBurned", "kcal"),
        proxy.getWorkoutRoutes(),
    ]);

    const distanceM = distance?.sumQuantity?.quantity ?? 0;
    const locations = routes
        .flatMap((r) => r.locations)
        .sort((a, b) => a.date.getTime() - b.date.getTime());
    if (distanceM < MIN_IMPORT_DISTANCE_M || locations.length < 2) return null;

    // 워치 운동의 duration 은 일시정지를 뺀 시간이다.
    const runTimeSec = proxy.duration?.quantity ?? 0;
    const bpm = heartRate?.averageQuantity?.quantity ?? 0;
    const totalSteps = steps?.sumQuantity?.quantity ?? 0;
    const cadence = runTimeSec > 0 ? (totalSteps / runTimeSec) * 60 : 0;
    const averagePace = runTimeSec > 0 ? runTimeSec / (distanceM / 1000) : 0;

    const { telemetries, elevationGain, elevationLoss } = routeToTelemetries(
        locations,
        {
            pauses: pauseIntervals(proxy.events ?? [], proxy.endDate),
            totalDistanceM: distanceM,
            bpm,
            cadence,
        }
    );

    return {
        workoutId: proxy.uuid,
        startedAt: proxy.startDate,
        telemetries,
        rawData: locations.map(toRawData),
        userDashboardData: {
            totalDistance: round(distanceM, 2),
            totalCalories: round(energy?.sumQuantity?.quantity ?? 0, 0),
            averagePace: round(averagePace, 0),
            averageCadence: round(cadence, 0),
            recentPointsPace: round(averagePace, 0),
            bpm: round(bpm, 0),
            totalElevationGain: round(elevationGain, 0),
            totalElevationLoss: round(elevationLoss, 0),
        },
        thumbnailUri: null,
        runTime: round(runTimeSec, 0),
        isPublic: true,
        // 이미 건강 앱에 있는 운동이다.
        skipHealthKit: true,
    };
}

/** 일시정지(직접·자동)부터 다음 재개까지. 끝나지 않은 정지는 운동 끝까지로 본다. */
export function pauseIntervals(
    events: readonly { type: WorkoutEventType; startDate: Date }[],
    workoutEnd: Date
): PauseInterval[] {
    const out: PauseInterval[] = [];
    let pausedAt: number | null = null;
    const sorted = [...events].sort(
        (a, b) => a.startDate.getTime() - b.startDate.getTime()
    );
    for (const e of sorted) {
        const t = e.startDate.getTime();
        if (
            e.type === WorkoutEventType.pause ||
            e.type === WorkoutEventType.motionPaused
        ) {
            if (pausedAt == null) pausedAt = t;
        } else if (
            e.type === WorkoutEventType.resume ||
            e.type === WorkoutEventType.motionResumed
        ) {
            if (pausedAt != null) {
                out.push({ start: pausedAt, end: t });
                pausedAt = null;
            }
        }
    }
    if (pausedAt != null) out.push({ start: pausedAt, end: workoutEnd.getTime() });
    return out;
}

/**
 * 경로 점을 텔레메트리로 바꾼다. 폰 러닝과 같은 규칙을 따른다.
 * - 일시정지 동안의 점은 isRunning=false 이고 시간·거리·페이스는 직전 값을 잇는다.
 * - 누적 거리는 경로에서 재되, 마지막 값이 운동 거리와 같도록 맞춘다.
 *   (워치 운동 거리는 GPS 와 걸음을 합쳐 잰 값이라 경로 합과 조금 다르다)
 *
 * 경로 점의 distance 는 직전 점과의 거리(m), speed 는 m/s 다.
 */
export function routeToTelemetries(
    locations: readonly WorkoutRouteLocation[],
    {
        pauses,
        totalDistanceM,
        bpm,
        cadence,
    }: {
        pauses: readonly PauseInterval[];
        totalDistanceM: number;
        bpm: number;
        cadence: number;
    }
): { telemetries: Telemetry[]; elevationGain: number; elevationLoss: number } {
    const isPaused = (t: number) =>
        pauses.some((p) => t >= p.start && t < p.end);

    const routeDistanceM = locations.reduce(
        (sum, l, i) =>
            i > 0 && !isPaused(l.date.getTime()) ? sum + (l.distance ?? 0) : sum,
        0
    );
    const scale =
        routeDistanceM > 0 && totalDistanceM > 0
            ? totalDistanceM / routeDistanceM
            : 1;

    const { smoothedAltitudes, totalGain, totalLoss } =
        computeElevationFromRoute({ locations }, 0.5, 0.8);

    const telemetries: Telemetry[] = [];
    let dist = 0;
    let pace = 0;
    let lastRunningTs = locations[0]?.date.getTime() ?? 0;

    locations.forEach((l, i) => {
        const t = l.date.getTime();
        const running = !isPaused(t);
        if (running) {
            if (i > 0) dist += (l.distance ?? 0) * scale;
            if (l.speed >= MIN_MOVING_SPEED_MPS) pace = 1000 / l.speed;
            lastRunningTs = t;
        }
        telemetries.push({
            timeStamp: lastRunningTs,
            lat: l.latitude,
            lng: l.longitude,
            dist: Number(dist.toFixed(2)),
            pace: Number(pace.toFixed(1)),
            alt: smoothedAltitudes[i] ?? l.altitude ?? 0,
            cadence: Math.round(cadence),
            bpm: Math.round(bpm),
            isRunning: running,
        });
    });

    return {
        telemetries,
        elevationGain: totalGain,
        elevationLoss: totalLoss,
    };
}

function toRawData(l: WorkoutRouteLocation): RawData {
    return {
        timestamp: l.date.getTime(),
        latitude: l.latitude,
        longitude: l.longitude,
        altitude: l.altitude ?? 0,
        speed: l.speed ?? 0,
        accuracy: l.horizontalAccuracy ?? 0,
        altitudeAccuracy: l.verticalAccuracy ?? 0,
        pressure: 0,
        course: l.course ?? 0,
    };
}
