import { Telemetry } from "@/src/apis/types/run";

/** 한 구간의 길이. 1km 마다 끊는다. */
export const SPLIT_DISTANCE_M = 1000;

export interface RunSplit {
    /** 몇 번째 구간인지. 1 부터 센다 */
    index: number;
    /** 이 구간에서 달린 거리(m). 마지막 구간은 1000 보다 짧을 수 있다 */
    distanceM: number;
    /** 이 구간에 걸린 시간(초) */
    durationSec: number;
    /** 1km 로 환산한 페이스(초/km) */
    paceSecPerKm: number;
    /** 구간 평균. 기록되지 않았으면 null */
    bpm: number | null;
    cadence: number | null;
    /** 1km 를 채우지 못한 마지막 구간 */
    isPartial: boolean;
}

/**
 * 기록을 1km 마다 끊어 구간별 시간과 페이스를 낸다.
 *
 * 쓸 수 있는 값은 이미 다 들어 있다.
 *   dist       누적 거리(m)
 *   timeStamp  밀리초. 멈춰 있는 동안은 값이 늘지 않으므로
 *              일시정지 시간은 저절로 빠진다
 *   bpm·cadence  표본마다의 값
 *
 * 경계는 표본 사이에 떨어진다. 1000m 를 처음 넘긴 표본을 그 구간의 끝으로 잡으면
 * 표본 간격만큼(보통 1초 안팎) 늦게 끊긴다. 그만큼을 다음 구간이 도로 가져가
 * 구간이 쌓여도 전체 시간과 어긋나지 않는다.
 *
 * 1km 를 채우지 못한 마지막 토막도 버리지 않고 isPartial 로 남긴다.
 * 1km 미만을 달린 기록은 그 토막 하나가 전부라, 버리면 화면이 빈다.
 */
export function getRunSplits(telemetries: Telemetry[]): RunSplit[] {
    if (telemetries.length < 2) return [];

    const splits: RunSplit[] = [];
    let startIdx = 0;
    let boundary = SPLIT_DISTANCE_M;

    const push = (endIdx: number, isPartial: boolean) => {
        const start = telemetries[startIdx];
        const end = telemetries[endIdx];
        const distanceM = end.dist - start.dist;
        if (distanceM <= 0) return;

        const durationSec = (end.timeStamp - start.timeStamp) / 1000;
        if (durationSec <= 0) return;

        const segment = telemetries.slice(startIdx, endIdx + 1);
        splits.push({
            index: splits.length + 1,
            distanceM,
            durationSec,
            paceSecPerKm: (durationSec / distanceM) * SPLIT_DISTANCE_M,
            bpm: average(segment.map((t) => t.bpm)),
            cadence: average(segment.map((t) => t.cadence)),
            isPartial,
        });
    };

    for (let i = 1; i < telemetries.length; i += 1) {
        if (telemetries[i].dist < boundary) continue;
        push(i, false);
        startIdx = i;
        boundary += SPLIT_DISTANCE_M;
    }

    const lastIdx = telemetries.length - 1;
    if (lastIdx > startIdx) push(lastIdx, true);

    return splits;
}

/**
 * 0 은 "0 이었다" 가 아니라 "기록되지 않았다" 이다.
 * 센서가 없으면 표본에 0 이 그대로 들어오므로, 섞어서 평균을 내면
 * 실제로 측정된 구간의 값까지 끌어내린다.
 */
function average(values: number[]): number | null {
    const measured = values.filter((v) => v > 0);
    if (measured.length === 0) return null;
    return Math.round(
        measured.reduce((sum, v) => sum + v, 0) / measured.length
    );
}
