/**
 * 고도 상승/하강 누적 — v2 stats의 pending-commit dead-band 이식
 *
 * 기압계 노이즈(±0.3~0.5m)가 상승/하강으로 누적되는 것을 막되,
 * 완만한 경사는 pending에 쌓였다가 임계값 도달 시 커밋되어 보존된다.
 * 고도가 null인 샘플은 비교 체인을 리셋한다 (v2 시맨틱 유지).
 */

import type { ElevationState } from "./types";

export function createElevationState(): ElevationState {
    return { lastAltitudeM: null, pendingM: 0, gainM: 0, lossM: 0 };
}

export function elevationStep(
    state: ElevationState,
    altitudeM: number | null,
    commitThresholdM: number
): ElevationState {
    if (state.lastAltitudeM == null || altitudeM == null) {
        return { ...state, lastAltitudeM: altitudeM };
    }

    const dz = altitudeM - state.lastAltitudeM;
    let pendingM = state.pendingM + dz;
    let gainM = state.gainM;
    let lossM = state.lossM;

    if (Math.abs(pendingM) >= commitThresholdM) {
        if (pendingM > 0) gainM += pendingM;
        else lossM += pendingM; // 음수 누적
        pendingM = 0;
    }

    return { lastAltitudeM: altitudeM, pendingM, gainM, lossM };
}
