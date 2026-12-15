/**
 * Doppler 배율 보정 — 직선 구간의 긴 기준선으로 폰 속도값의 배율 편향을 잡는다 (SA-11)
 *
 * 실기록 직선 구간 16,705개에서 폰 속도값 적분이 끝점 직선거리보다 중앙 -3.4%
 * (기기마다 0~-15%) 짧았다. 직선거리는 실제 경로보다 길 수 없고, 끝점을 몇 픽스
 * 평균하고 기준선이 100m 넘게 길어서 위치 지터에 거의 안 부푼다.
 * SA-1에서 지운 예전 되보정은 1초 간격 좌표 함의 속도를 써서 간격마다 지터가
 * 더해져 위로 편향됐다(+13~14%). 여기서는 짧은 간격 좌표 거리를 쓰지 않는다.
 *
 * 순수 함수: 상태를 받아 새 상태를 돌려준다.
 */

import type { DopplerCalConfig } from "./config";
import type { DopplerCalSample, DopplerCalState } from "./types";

export function createDopplerCalState(): DopplerCalState {
    return { window: [], ratios: [], scale: 1 };
}

/** 창만 비운다 (정지·갭·재초기화로 ENU 원점이 바뀔 때). 학습한 배율은 유지 */
export function resetDopplerCalWindow(state: DopplerCalState): DopplerCalState {
    return state.window.length ? { ...state, window: [] } : state;
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2
        ? sorted[mid]
        : 0.5 * (sorted[mid - 1] + sorted[mid]);
}

/** 모은 비율로 배율을 정한다. 표본이 적으면 1.0 쪽으로 당긴다 */
export function dopplerScaleOf(
    ratios: number[],
    config: DopplerCalConfig
): number {
    if (!ratios.length) return 1;
    const n = ratios.length;
    const shrunk = 1 + ((median(ratios) - 1) * n) / (n + config.priorWeight);
    return Math.min(config.maxScale, Math.max(config.minScale, shrunk));
}

/**
 * 창 하나의 (끝점 직선거리 / Doppler 적분) 비율. 직선이 아니거나 짧으면 null.
 * 끝점은 앞뒤 endpointSec 안의 픽스 평균(홀수 개로 맞춰 가운데 픽스가 시간 중심)이고,
 * Doppler는 두 시간 중심 사이를 사다리꼴로 적분한다.
 */
export function windowRatio(
    window: DopplerCalSample[],
    config: DopplerCalConfig
): number | null {
    const n = window.length;
    if (n < 2) return null;
    const t0 = window[0].timestampMs;
    const tN = window[n - 1].timestampMs;
    const endMs = config.endpointSec * 1000;
    let head = 0;
    while (head < n && window[head].timestampMs - t0 <= endMs) head++;
    let tail = 0;
    while (tail < n && tN - window[n - 1 - tail].timestampMs <= endMs) tail++;
    let k = Math.min(head, tail);
    if (k % 2 === 0) k -= 1;
    if (k < 3 || n < 2 * k + 1) return null;

    const meanOf = (from: number, to: number) => {
        let x = 0;
        let y = 0;
        for (let i = from; i < to; i++) {
            x += window[i].x;
            y += window[i].y;
        }
        return { x: x / (to - from), y: y / (to - from) };
    };
    const a = meanOf(0, k);
    const b = meanOf(n - k, n);
    const chord = Math.hypot(b.x - a.x, b.y - a.y);
    if (chord < config.minChordM) return null;

    // 직선 판정: 5픽스 이동평균 궤적이 끝점 직선에서 maxDeviationM 안
    const ux = (b.x - a.x) / chord;
    const uy = (b.y - a.y) / chord;
    for (let i = 0; i < n; i++) {
        const from = Math.max(0, i - 2);
        const to = Math.min(n, i + 3);
        const p = meanOf(from, to);
        const deviation = Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux);
        if (deviation > config.maxDeviationM) return null;
    }

    const first = (k - 1) / 2;
    const last = n - 1 - (k - 1) / 2;
    let dopplerM = 0;
    for (let i = first + 1; i <= last; i++) {
        const dtSec = (window[i].timestampMs - window[i - 1].timestampMs) / 1000;
        dopplerM += 0.5 * (window[i].speedMps + window[i - 1].speedMps) * dtSec;
    }
    if (dopplerM <= 0) return null;

    const ratio = chord / dopplerM;
    if (ratio < config.minRatio || ratio > config.maxRatio) return null;
    return ratio;
}

/**
 * 수용 픽스 하나를 반영한다. sample이 null이면(Doppler 없음, 정지) 창을 비운다.
 * 창이 windowSec를 채우면 비율을 재고, 직선이면 비율을 모으고 창을 새로 시작,
 * 아니면 slideSec만큼 앞을 버리고 계속 본다.
 */
export function dopplerCalStep(
    state: DopplerCalState,
    sample: DopplerCalSample | null,
    config: DopplerCalConfig
): DopplerCalState {
    if (!sample) return resetDopplerCalWindow(state);

    const prev = state.window[state.window.length - 1];
    let window =
        prev &&
        sample.timestampMs - prev.timestampMs <= config.maxSampleGapSec * 1000
            ? [...state.window, sample]
            : [sample];

    const spanMs = () =>
        window[window.length - 1].timestampMs - window[0].timestampMs;
    if (spanMs() < config.windowSec * 1000) return { ...state, window };

    const ratio = windowRatio(window, config);
    if (ratio != null) {
        const ratios = [...state.ratios, ratio].slice(-config.maxRatios);
        return {
            window: [sample],
            ratios,
            scale: dopplerScaleOf(ratios, config),
        };
    }

    const keepFromMs =
        sample.timestampMs - (config.windowSec - config.slideSec) * 1000;
    window = window.filter((s) => s.timestampMs >= keepFromMs);
    return { ...state, window };
}
