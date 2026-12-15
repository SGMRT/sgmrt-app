import {
  createElevationState,
  elevationStep,
} from "@/src/features/run/engine/elevation"
import type { ElevationState } from "@/src/features/run/engine/types"

const THRESHOLD = 1.0

function run(altitudes: (number | null)[]): ElevationState {
  let state = createElevationState()
  for (const alt of altitudes) {
    state = elevationStep(state, alt, THRESHOLD)
  }
  return state
}

describe("elevation (dead-band)", () => {
  it("임계값 미만의 기압 노이즈는 gain/loss에 커밋되지 않는다", () => {
    const state = run([50, 50.3, 49.8, 50.2, 49.9, 50.1])
    expect(state.gainM).toBe(0)
    expect(state.lossM).toBe(0)
  })

  it("완만한 오르막은 pending에 쌓였다가 임계값 도달 시 커밋된다", () => {
    // +0.4m × 5 = +2.0m — 임계값(1.0) 도달 시점에 1.2 커밋, 잔여 0.8은 pending
    const state = run([50, 50.4, 50.8, 51.2, 51.6, 52.0])
    expect(state.gainM).toBeCloseTo(1.2, 5)
    expect(state.pendingM).toBeCloseTo(0.8, 5)
    // 커밋 + pending 합산으로 총 변화(2.0m)는 보존된다
    expect(state.gainM + state.pendingM).toBeCloseTo(2.0, 5)
    expect(state.lossM).toBe(0)
  })

  it("하강은 loss에 음수로 누적된다", () => {
    const state = run([50, 48.5, 47.0])
    expect(state.lossM).toBeCloseTo(-3.0, 5)
    expect(state.gainM).toBe(0)
  })

  it("오르내림이 섞이면 상쇄 후 순변화만 커밋된다", () => {
    // +0.6 → -0.6 → +0.6 → -0.6: pending이 상쇄되어 커밋 없음
    const state = run([50, 50.6, 50, 50.6, 50])
    expect(state.gainM).toBe(0)
    expect(state.lossM).toBe(0)
  })

  it("null 고도는 비교 체인을 리셋한다 (큰 점프 미커밋)", () => {
    // 50 → (유실) → 80: null을 사이에 두면 30m 점프가 커밋되지 않음
    const state = run([50, null, 80, 80.2])
    expect(state.gainM).toBe(0)
    expect(state.lossM).toBe(0)
    expect(state.lastAltitudeM).toBe(80.2)
  })

  it("체인 리셋 후에는 새 기준으로 정상 누적한다", () => {
    const state = run([50, null, 80, 81.5])
    expect(state.gainM).toBeCloseTo(1.5, 5)
  })
})
