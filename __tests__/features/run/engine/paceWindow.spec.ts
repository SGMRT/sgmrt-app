import { ENGINE_CONFIG } from "@/src/features/run/engine/config"
import {
  createPaceState,
  paceStep,
} from "@/src/features/run/engine/paceWindow"
import type { PaceState } from "@/src/features/run/engine/types"

const PACE = ENGINE_CONFIG.pace
const T0 = 1_700_000_000_000

describe("paceWindow (윈도우 합산)", () => {
  it("윈도우 합산으로 페이스를 계산한다 (3.333m/s → 300초/km)", () => {
    let s = createPaceState()
    for (let i = 1; i <= 5; i++) {
      s = paceStep(s, 1000 / 300, 1000, T0 + i * 1000, PACE)
    }
    expect(s.lastPaceSecPerKm).toBeCloseTo(300, 1)
  })

  it("웜업: 윈도우 누적 3초 미만에서는 페이스를 내지 않는다 (1샘플 순간값 차단)", () => {
    let s = createPaceState()
    // 가속 구간: 첫 샘플은 느리고(=순간 페이스 480) 이후 정상
    s = paceStep(s, 2.08, 1000, T0 + 1000, PACE)
    expect(s.lastPaceSecPerKm).toBeNull()
    s = paceStep(s, 1000 / 300, 1000, T0 + 2000, PACE)
    expect(s.lastPaceSecPerKm).toBeNull()
    // 3초 도달 시점부터 이미 평균된 값으로 등장
    s = paceStep(s, 1000 / 300, 1000, T0 + 3000, PACE)
    expect(s.lastPaceSecPerKm).not.toBeNull()
    expect(s.lastPaceSecPerKm!).toBeLessThan(400)
    expect(s.lastPaceSecPerKm!).toBeGreaterThan(290)
  })

  it("델타 0(정지)은 윈도우에 반영되지 않고 sticky로 유지된다", () => {
    let s = createPaceState()
    for (let i = 1; i <= 3; i++) {
      s = paceStep(s, 1000 / 300, 1000, T0 + i * 1000, PACE)
    }
    const before = s.lastPaceSecPerKm
    expect(before).toBeCloseTo(300, 1)
    s = paceStep(s, 0, 1000, T0 + 4000, PACE)
    expect(s.lastPaceSecPerKm).toBe(before)
    expect(s.window).toHaveLength(3)
  })

  it("물리적으로 불가능한 페이스(90초/km 미만)는 거부된다", () => {
    let s = createPaceState()
    for (let i = 1; i <= 3; i++) {
      s = paceStep(s, 1000 / 300, 1000, T0 + i * 1000, PACE)
    }
    // 20m/s (50초/km) 스파이크
    s = paceStep(s, 20, 1000, T0 + 4000, PACE)
    expect(s.lastPaceSecPerKm).toBeCloseTo(300, 1)
    expect(s.window).toHaveLength(3)
  })

  it("초저속(1200초/km 초과)은 윈도우를 오염시키지 않는다", () => {
    let s = createPaceState()
    for (let i = 1; i <= 3; i++) {
      s = paceStep(s, 1000 / 300, 1000, T0 + i * 1000, PACE)
    }
    s = paceStep(s, 0.5, 1000, T0 + 4000, PACE) // 2000초/km
    expect(s.lastPaceSecPerKm).toBeCloseTo(300, 1)
  })

  it("윈도우(10초)를 벗어난 항목은 제거된다", () => {
    let s = createPaceState()
    // 느린 구간 (600초/km)
    for (let i = 1; i <= 3; i++) {
      s = paceStep(s, 1000 / 600, 1000, T0 + i * 1000, PACE)
    }
    // 12초 후부터 빠른 구간 (300초/km) — 이전 항목은 cutoff 밖
    for (let i = 13; i <= 15; i++) {
      s = paceStep(s, 1000 / 300, 1000, T0 + i * 1000, PACE)
    }
    expect(s.window).toHaveLength(3)
    expect(s.lastPaceSecPerKm).toBeCloseTo(300, 1)
  })

  it("윈도우보다 긴 갭은 창을 비우고 해당 구간 단독 페이스로 재시작한다", () => {
    let s = createPaceState()
    for (let i = 1; i <= 5; i++) {
      s = paceStep(s, 1000 / 300, 1000, T0 + i * 1000, PACE)
    }
    // 30초 갭 동안 100m (터널 직선 보간)
    s = paceStep(s, 100, 30_000, T0 + 35_000, PACE)
    expect(s.window).toHaveLength(1)
    expect(s.lastPaceSecPerKm).toBeCloseTo(300, 0)
  })
})
