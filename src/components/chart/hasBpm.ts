/**
 * 심박 차트를 그릴 값이 있는지.
 *
 * 심박은 시계나 밴드가 있어야 들어온다. 없는 기록은 모든 점이 0 이고,
 * 그 값으로 차트를 그리면 바닥에 눌어붙은 직선 하나가 나와 "심박이 0 이었다"
 * 로 읽힌다. 재지 못한 것과 0 인 것은 다르다.
 *
 * 고도의 [hasAltitude] 와 같은 꼴이다. 둘 다 "센서가 없으면 0 으로 채워져
 * 온다" 는 같은 사정을 다룬다.
 */
export function hasBpm(telemetries: { bpm?: number }[] | undefined) {
    return (telemetries ?? []).some((telemetry) => !!telemetry.bpm);
}
