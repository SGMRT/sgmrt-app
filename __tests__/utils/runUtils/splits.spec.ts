import { getRunSplits } from "@/src/utils/runUtils/splits";
import type { Telemetry } from "@/src/apis/types/run";

/** 거리(m)와 경과 시간(초)만 주고 나머지는 기본값으로 채운다 */
const sample = (
    dist: number,
    sec: number,
    extra: Partial<Telemetry> = {}
): Telemetry => ({
    timeStamp: sec * 1000,
    lat: 0,
    lng: 0,
    dist,
    pace: 0,
    alt: 0,
    cadence: 0,
    bpm: 0,
    isRunning: true,
    ...extra,
});

describe("getRunSplits", () => {
    it("표본이 모자라면 구간이 없다", () => {
        expect(getRunSplits([])).toEqual([]);
        expect(getRunSplits([sample(0, 0)])).toEqual([]);
    });

    it("1km 를 채울 때마다 구간을 끊는다", () => {
        const telemetries = [
            sample(0, 0),
            sample(500, 150),
            sample(1000, 300),
            sample(1500, 440),
            sample(2000, 580),
        ];
        const splits = getRunSplits(telemetries);

        expect(splits).toHaveLength(2);
        expect(splits[0].index).toBe(1);
        expect(splits[0].durationSec).toBe(300);
        expect(splits[0].paceSecPerKm).toBe(300);
        expect(splits[0].isPartial).toBe(false);
        expect(splits[1].durationSec).toBe(280);
        expect(splits[1].paceSecPerKm).toBe(280);
    });

    it("1km 를 못 채운 마지막 토막도 남긴다", () => {
        const splits = getRunSplits([
            sample(0, 0),
            sample(1000, 300),
            sample(1400, 420),
        ]);

        expect(splits).toHaveLength(2);
        expect(splits[1].isPartial).toBe(true);
        expect(splits[1].distanceM).toBe(400);
        expect(splits[1].durationSec).toBe(120);
        // 400m 를 120초에 달렸으면 1km 환산 300초
        expect(splits[1].paceSecPerKm).toBe(300);
    });

    it("1km 에 못 미치는 기록은 토막 하나가 전부다", () => {
        const splits = getRunSplits([sample(0, 0), sample(540, 196)]);

        expect(splits).toHaveLength(1);
        expect(splits[0].isPartial).toBe(true);
        expect(splits[0].distanceM).toBe(540);
    });

    it("멈춰 있던 동안은 시간이 늘지 않아 구간에서 빠진다", () => {
        // 300초에 1km 를 달리고, 멈춰 있는 동안 timeStamp 가 그대로다
        const splits = getRunSplits([
            sample(0, 0),
            sample(1000, 300),
            sample(1000, 300),
            sample(2000, 600),
        ]);

        expect(splits[0].durationSec).toBe(300);
        expect(splits[1].durationSec).toBe(300);
    });

    it("기록되지 않은 0 은 평균에서 뺀다", () => {
        const splits = getRunSplits([
            sample(0, 0, { bpm: 0, cadence: 0 }),
            sample(500, 150, { bpm: 150, cadence: 180 }),
            sample(1000, 300, { bpm: 160, cadence: 170 }),
        ]);

        expect(splits[0].bpm).toBe(155);
        expect(splits[0].cadence).toBe(175);
    });

    it("센서가 아예 없으면 null 로 남긴다", () => {
        const splits = getRunSplits([sample(0, 0), sample(1000, 300)]);

        expect(splits[0].bpm).toBeNull();
        expect(splits[0].cadence).toBeNull();
    });
});
