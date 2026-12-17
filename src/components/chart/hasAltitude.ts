/**
 * 고도 차트를 그릴 값이 있는지.
 *
 * 고도를 재지 못하는 기기나 시뮬레이터에서 만든 기록은 모든 점의 고도가 0 이다.
 * 그런 값으로 차트를 그리면 눈금만 있고 선이 없는 빈 틀이 나와 고장 난 것처럼 보인다.
 *
 * 두 화면이 각각 판단하고 있었다. 코스 상세는 차트를 통째로 감췄고
 * 러닝 결과는 빈 틀을 그렸다. 같은 기록인데 화면마다 달랐다. 여기서 한 번만 정한다.
 */
export function hasAltitude(telemetries: { alt?: number }[] | undefined) {
    return (telemetries ?? []).some((telemetry) => !!telemetry.alt);
}
