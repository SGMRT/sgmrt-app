import { getCalories } from "@/src/utils/runUtils";
import { GPS_PIPELINE_VERSION } from "../filters/config";
import { paceCalculator } from "../pace/PaceCalculator";
import { RawRunData } from "../types";

export interface RunningStats {
    totalTimeMs: number;
    totalDistanceM: number;
    avgPaceSecPerKm: number | null;
    avgCadenceSpm: number | null;
    currentPaceSecPerKm: number | null;
    currentCadenceSpm: number | null;
    calories: number | null;
    gainM: number;
    lossM: number;
    bpm: number | null;
    last?: RawRunData;
    _window: {
        ts: number;
        dist: number;
        deltaSteps: number;
    }[];
    _totalSteps: number;
    _stepInvalid: boolean;
    _stepStaleCount: number;
    /** 커밋 대기 중인 고도 변화량 (m, 노이즈 dead-band용) — v2 전용 */
    _pendingAltM: number;
    /**
     * v3 엔진 누적값 앵커 (마지막으로 소비한 스냅샷 총량)
     *
     * 일시정지/코스 대기/완주 대기 중에는 updateStats가 호출되지 않아
     * 앵커가 멈추고, 재진입 시 zeroDt 샘플이 앵커만 갱신(가산 없음)하므로
     * 그 구간의 엔진 누적분이 기록에서 정확히 배제된다.
     */
    _engineAnchor: { dist: number; gain: number; loss: number } | null;
}

export const DEFAULT_STATS: RunningStats = {
    totalTimeMs: 0,
    totalDistanceM: 0,
    avgPaceSecPerKm: null,
    avgCadenceSpm: null,
    currentPaceSecPerKm: null,
    currentCadenceSpm: null,
    calories: null,
    gainM: 0,
    lossM: 0,
    bpm: null,
    _window: [],
    _totalSteps: 0,
    _stepInvalid: false,
    _stepStaleCount: 0,
    _pendingAltM: 0,
    _engineAnchor: null,
};

const PACE_WINDOW_MS = 10_000;
/**
 * 고도 변화 커밋 임계값 (m) — v2 전용
 * (v3는 엔진이 dead-band 적용된 gain/loss를 소유)
 */
const ALT_COMMIT_THRESHOLD_M = 1.0;
/**
 * 짧은 dt 샘플 무시 임계값 — v2 전용
 * v3에서는 총량이 누적값이라 샘플 드롭이 유실을 만들지 않지만,
 * v2는 델타 소모 구조라 이 가드가 서브초 배달에서 거리를 유실시킨다.
 */
const MIN_ACCEPT_DT_SEC = 0.8;

function secPerKmFrom(distM: number, dtSec: number): number | null {
    if (distM <= 0 || dtSec <= 0) return null;
    const v = distM / dtSec;
    if (v <= 0) return null;
    const pace = 1000 / v;
    return pace;
}

function cloneWindow(win: RunningStats["_window"]) {
    return win.map((w) => ({ ...w }));
}

export interface UpdateStatsOptions {
    zeroDt?: boolean;
    /** 사용자 체중 (kg), 기본값 70 */
    weight?: number;
}

export function updateStats(
    prev: RunningStats,
    sample: RawRunData,
    options?: UpdateStatsOptions
): RunningStats {
    const weight = options?.weight ?? 70;
    const last = prev.last;
    const zero = !!options?.zeroDt;
    const engine = GPS_PIPELINE_VERSION === "v3" ? sample.engine : undefined;

    const next: RunningStats = {
        ...prev,
        // _window는 v2 페이스 계산 전용 — v3(engine)에서는 항상 비워 둔다
        _window:
            engine || zero || prev._stepInvalid
                ? []
                : cloneWindow(prev._window),
        _totalSteps: prev._totalSteps ?? 0,
        _stepInvalid: zero ? true : prev._stepInvalid,
    };

    // --- 시간 증분 (수용 여부 판단 이전에 dt 계산만) ---
    let dtMs = 0;
    if (!zero && last) {
        dtMs = Math.max(0, sample.timestamp - last.timestamp);
    }
    const dtSec = dtMs / 1000;

    // v2 전용: 짧은 dt 샘플은 완전 무시 (v3는 누적값 소비라 불필요)
    if (!engine && !zero && last && dtSec > 0 && dtSec < MIN_ACCEPT_DT_SEC) {
        return prev;
    }

    // 수용 결정 이후에만 시간 누적
    if (!zero && last) {
        next.totalTimeMs += dtMs;
    }

    // --- 거리/고도 증분 ---
    let rawPace: number | null;

    if (engine) {
        // v3: 엔진 누적값의 차분만 소비한다.
        // 앵커보다 작아진 누적값은 엔진 재시작(태스크 콜드 리스타트)으로
        // 간주하고 가산 없이 재기준한다.
        const anchor = prev._engineAnchor;
        const engineReset =
            anchor != null && engine.totalDistanceM < anchor.dist - 1e-6;

        if (anchor == null || zero || engineReset) {
            // 첫 샘플 / 재개 / 엔진 재시작: 앵커만 갱신 (해당 구간 배제)
        } else {
            next.totalDistanceM += Math.max(
                0,
                engine.totalDistanceM - anchor.dist
            );
            next.gainM += Math.max(0, engine.gainM - anchor.gain);
            next.lossM += Math.min(0, engine.lossM - anchor.loss);
        }
        next._engineAnchor = {
            dist: engine.totalDistanceM,
            gain: engine.gainM,
            loss: engine.lossM,
        };

        rawPace = engine.currentPaceSecPerKm;
    } else {
        // v2 (또는 engine 메타 없는 샘플 방어 폴백): 필터링된 델타 소비
        const rawDist = sample.distance ?? 0; // Δdistance (m)
        let filteredDistM = zero ? 0 : rawDist;
        if (sample.movementState === "STATIONARY") {
            filteredDistM = 0;
        }

        next.totalDistanceM += filteredDistM;

        // 고도 누적 (pending-commit dead-band)
        if (!zero && last && last.altitude != null && sample.altitude != null) {
            const dz = sample.altitude - last.altitude;
            next._pendingAltM = (prev._pendingAltM ?? 0) + dz;
            if (Math.abs(next._pendingAltM) >= ALT_COMMIT_THRESHOLD_M) {
                if (next._pendingAltM > 0) next.gainM += next._pendingAltM;
                else next.lossM += next._pendingAltM; // 음수 누적
                next._pendingAltM = 0;
            }
        }

        // 창 슬라이드 (cutoff는 push 이전)
        const cutoff = sample.timestamp - PACE_WINDOW_MS;
        while (next._window.length && next._window[0].ts < cutoff) {
            next._window.shift();
        }

        next._window.push({
            ts: sample.timestamp,
            dist: filteredDistM,
            deltaSteps: sample.steps?.deltaSteps ?? 0,
        });

        // 페이스 계산
        const paceResult = paceCalculator.calculate(
            filteredDistM,
            dtMs,
            sample.timestamp
        );
        rawPace = paceResult.currentPace;
    }

    // --- 스텝 증분 ---
    const deltaSteps = sample.steps?.deltaSteps ?? 0;

    if (deltaSteps > 0 || (deltaSteps === 0 && next._totalSteps === 0)) {
        if (next._stepInvalid) {
            next._stepInvalid = false;
        } else {
            next._totalSteps += deltaSteps;
        }
    }

    let rawCadence = sample.steps ? (sample.steps.last5sSteps / 5) * 60 : null;

    if (rawCadence != null && rawCadence > 300) {
        rawCadence = null;
    }

    // sticky
    next.currentPaceSecPerKm = rawPace ?? prev.currentPaceSecPerKm ?? null;
    next.currentCadenceSpm = rawCadence ?? prev.currentCadenceSpm ?? null;
    next.bpm = sample.bpm ?? prev.bpm ?? null;

    // 평균
    next.avgPaceSecPerKm = secPerKmFrom(
        next.totalDistanceM,
        next.totalTimeMs / 1000
    );

    const totalTimeSec = next.totalTimeMs / 1000;
    next.avgCadenceSpm =
        totalTimeSec > 0 && (next._totalSteps ?? 0) > 0
            ? ((next._totalSteps ?? 0) / totalTimeSec) * 60
            : prev.avgCadenceSpm ?? null;

    next.calories = getCalories({
        distance: next.totalDistanceM,
        timeInSec: totalTimeSec,
        weight: weight ?? 70,
    });

    next.last = sample;
    return next;
}
