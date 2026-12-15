/**
 * location.task의 엔진용 걸음 시맨틱 (SA-1)
 * 0은 "실제로 걸음 없음"일 때만, 페도미터 배달 간격 사이는 null(모름).
 */
jest.mock("expo-task-manager", () => ({ defineTask: jest.fn() }))
jest.mock("expo-sensors", () => ({ Barometer: {} }))
jest.mock("expo-sensors/build/Pedometer", () => ({ getStepCountAsync: jest.fn() }))
jest.mock("@/src/utils/devLog", () => ({ devLog: jest.fn() }))
jest.mock("@/src/utils/sentryTools", () => ({
  addWarn: jest.fn(),
  captureError: jest.fn(),
  ERROR_PRIORITY: { HIGH: "high", MEDIUM: "medium", LOW: "low" },
}))

import { engineStepDelta } from "@/src/features/run/task/location.task"

const T = 1_700_000_000_000

describe("engineStepDelta", () => {
  it("페도미터 데이터가 한 번도 없으면 null", () => {
    expect(engineStepDelta(null, null, T)).toBeNull()
  })

  it("첫 샘플은 누적 걸음 수를 그대로 돌려준다", () => {
    expect(engineStepDelta({ totalSteps: 12, timestamp: T }, null, T)).toBe(12)
  })

  it("새 샘플이면 직전 샘플과의 차이", () => {
    const last = { totalSteps: 100, timestamp: T }
    const cur = { totalSteps: 108, timestamp: T + 3000 }
    expect(engineStepDelta(cur, last, T + 3000)).toBe(8)
  })

  it("새 샘플인데 걸음이 그대로면 0(걸음 없음)", () => {
    const last = { totalSteps: 100, timestamp: T }
    const cur = { totalSteps: 100, timestamp: T + 1000 }
    expect(engineStepDelta(cur, last, T + 1000)).toBe(0)
  })

  it("배달 간격 사이(같은 샘플 재사용)는 null(모름)", () => {
    const last = { totalSteps: 100, timestamp: T }
    expect(engineStepDelta(last, last, T + 2000)).toBeNull()
    expect(engineStepDelta(null, last, T + 3900)).toBeNull()
  })

  it("새 샘플 없이 4초가 지나면 0(걸음 없음 — iOS는 정지 중 배달하지 않는다)", () => {
    const last = { totalSteps: 100, timestamp: T }
    expect(engineStepDelta(last, last, T + 4000)).toBe(0)
    expect(engineStepDelta(null, last, T + 10_000)).toBe(0)
  })
})
