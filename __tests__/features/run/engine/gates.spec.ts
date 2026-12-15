import { ENGINE_CONFIG } from "@/src/features/run/engine/config"
import { evaluateGate } from "@/src/features/run/engine/gates"
import type { GateAnchor } from "@/src/features/run/engine/types"

const GATES = ENGINE_CONFIG.gates

const anchor: GateAnchor = {
  x: 0,
  y: 0,
  timestampMs: 0,
  impliedSpeedMps: 3,
}

describe("gates", () => {
  it("accuracy > 50m 하드 거부 (재초기화 카운터 미포함)", () => {
    const verdict = evaluateGate(anchor, 3, 0, 1000, 60, GATES)
    expect(verdict).toEqual({
      action: "reject",
      reason: "accuracy",
      countsTowardReinit: false,
    })
  })

  it("accuracy 30m는 수용 (v2의 20m 하드컷 완화)", () => {
    const verdict = evaluateGate(anchor, 3, 0, 1000, 30, GATES)
    expect(verdict.action).toBe("accept")
  })

  it("첫 픽스(앵커 없음)는 수용", () => {
    const verdict = evaluateGate(null, 0, 0, 0, 5, GATES)
    expect(verdict.action).toBe("accept")
  })

  it("dt <= 0 (중복/역전)은 거부하되 카운터 미포함", () => {
    const verdict = evaluateGate(anchor, 3, 0, 0, 5, GATES)
    expect(verdict).toEqual({
      action: "reject",
      reason: "duplicate",
      countsTowardReinit: false,
    })
  })

  it("함의 속도 > 12m/s 거부 (카운터 포함)", () => {
    const verdict = evaluateGate(anchor, 100, 0, 1000, 5, GATES)
    expect(verdict).toEqual({
      action: "reject",
      reason: "speed",
      countsTowardReinit: true,
    })
  })

  it("터널 회복: 긴 dt의 정상 이동은 수용 (시간 인지)", () => {
    // 30초간 200m = 6.67 m/s, 가속도 |6.67-3|/30 = 0.12 m/s²
    const verdict = evaluateGate(anchor, 200, 0, 30000, 5, GATES)
    expect(verdict.action).toBe("accept")
    if (verdict.action === "accept") {
      expect(verdict.impliedSpeedMps).toBeCloseTo(6.67, 1)
    }
  })

  it("가속도 > 5m/s² 거부", () => {
    // 3 m/s → 1초 만에 10 m/s (가속도 7 m/s²)
    const verdict = evaluateGate(anchor, 10, 0, 1000, 5, GATES)
    expect(verdict).toEqual({
      action: "reject",
      reason: "acceleration",
      countsTowardReinit: true,
    })
  })

  it("비유한 좌표는 invalid 거부", () => {
    const verdict = evaluateGate(anchor, NaN, 0, 1000, 5, GATES)
    expect(verdict).toEqual({
      action: "reject",
      reason: "invalid",
      countsTowardReinit: false,
    })
  })
})
