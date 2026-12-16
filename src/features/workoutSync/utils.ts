export const wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

export const round = (value: number, digits = 0) =>
    Number(value.toFixed(digits));

/** EMA로 고도 스무딩 */
export function smoothElevationEMA(
    elevations: number[],
    alpha = 0.25
): number[] {
    if (!elevations.length) return [];

    const smoothed: number[] = [];
    let ema = elevations[0];
    smoothed.push(ema);

    for (let i = 1; i < elevations.length; i++) {
        ema = alpha * elevations[i] + (1 - alpha) * ema;
        smoothed.push(ema);
    }

    return smoothed;
}

/** 경로 고도를 스무딩해 누적 상승·하강(음수)을 구한다 */
export function computeElevationFromRoute(
    route: { locations: readonly { altitude?: number }[] },
    alpha = 0.25,
    deadzoneMeters = 1
) {
    const rawAlts = route.locations.map((r) => r.altitude ?? 0);
    const smoothed = smoothElevationEMA(rawAlts, alpha);

    let totalGain = 0;
    let totalLoss = 0;

    for (let i = 1; i < smoothed.length; i++) {
        const diff = smoothed[i] - smoothed[i - 1];

        if (diff > deadzoneMeters) {
            totalGain += diff;
        } else if (diff < -deadzoneMeters) {
            totalLoss += diff;
        }
    }

    return { smoothedAltitudes: smoothed, totalGain, totalLoss };
}
