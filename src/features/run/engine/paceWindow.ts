/**
 * 윈도우 합산 페이스 — v2 PaceCalculator 알고리즘의 순수 함수 이식
 *
 * 최근 윈도우(기본 10초)의 거리 합/시간 합으로 페이스를 계산한다.
 * 샘플별 역수 평균은 Jensen 부등식으로 느린 쪽에 편향되지만
 * 합산 후 나누기는 편향이 없다 (v2에서 검증된 방식).
 *
 * - 정지(델타 0) 구간은 윈도우에 반영하지 않음 → sticky 동결 (제품 정책)
 * - 윈도우보다 긴 갭은 창을 비우고 새로 시작 (해당 구간 단독 페이스)
 */

import type { EnginePaceConfig } from "./config";
import type { PaceState } from "./types";

export function createPaceState(): PaceState {
    return { window: [], lastPaceSecPerKm: null };
}

export function paceStep(
    state: PaceState,
    distanceDeltaM: number,
    timeDeltaMs: number,
    timestampMs: number,
    config: EnginePaceConfig
): PaceState {
    if (distanceDeltaM <= 0 || timeDeltaMs <= 0) {
        return state;
    }

    // 순간 페이스 (초/km) = ms/m — 이상치는 윈도우 오염 방지 위해 거부
    const instantPace = timeDeltaMs / distanceDeltaM;
    if (
        instantPace > config.outlierPaceThreshold ||
        instantPace < config.minPaceSecPerKm
    ) {
        return state;
    }

    const windowMs = config.windowSec * 1000;

    // 윈도우보다 긴 갭(터널/재개)은 이전 창을 비우고 새로 시작
    const window =
        timeDeltaMs > windowMs
            ? []
            : state.window.filter((e) => e.timestampMs >= timestampMs - windowMs);

    window.push({
        distanceM: distanceDeltaM,
        timeMs: timeDeltaMs,
        timestampMs,
    });

    let sumDistM = 0;
    let sumTimeMs = 0;
    for (const entry of window) {
        sumDistM += entry.distanceM;
        sumTimeMs += entry.timeMs;
    }

    // 웜업 게이트: 누적 시간이 최소치를 채우기 전엔 1~2샘플 순간값을
    // 평균처럼 내보내지 않는다 (시작 직후 페이스 튐 방지)
    if (sumTimeMs < config.minWindowTimeMs) {
        return { window, lastPaceSecPerKm: state.lastPaceSecPerKm };
    }

    return {
        window,
        lastPaceSecPerKm: sumTimeMs / sumDistM,
    };
}
