/**
 * location.task v3 경로 고유 동작 검증
 *
 * (직렬화/에러 복구/스테일 센서는 location.task.spec.ts에서 검증 —
 * 여기서는 v3 엔진 경로의 태스크 계약만 다룬다)
 */
import { getStepCountAsync } from "expo-sensors/build/Pedometer"
import * as TaskManager from "expo-task-manager"

jest.mock("expo-task-manager", () => ({
  defineTask: jest.fn(),
}))

jest.mock("expo-sensors", () => ({
  Barometer: {},
}))

jest.mock("expo-sensors/build/Pedometer", () => ({
  getStepCountAsync: jest.fn(),
}))

jest.mock("@/src/utils/devLog", () => ({
  devLog: jest.fn(),
}))

jest.mock("@/src/utils/sentryTools", () => ({
  addWarn: jest.fn(),
  captureError: jest.fn(),
  ERROR_PRIORITY: { HIGH: "high", MEDIUM: "medium", LOW: "low" },
}))

import { joinedState } from "@/src/features/run/store/joinedState"
import { sharedSensorStore } from "@/src/features/run/store/sensorStore"
import type { RawRunData } from "@/src/features/run/types"

import "@/src/features/run/task/location.task"

const taskCallback = (TaskManager.defineTask as jest.Mock).mock
  .calls[0][1] as (body: { data: unknown; error: unknown }) => Promise<void>

const T0 = 1_700_000_000_000

function makeLocation(overrides: {
  timestamp: number
  latitude?: number
  longitude?: number
  accuracy?: number
  speed?: number
  heading?: number
}) {
  return {
    timestamp: overrides.timestamp,
    coords: {
      latitude: overrides.latitude ?? 37.5,
      longitude: overrides.longitude ?? 127.0,
      accuracy: overrides.accuracy ?? 5,
      altitude: 50,
      altitudeAccuracy: 5,
      speed: overrides.speed ?? 1000 / 300,
      heading: overrides.heading ?? 0,
    },
  }
}

async function deliver(locations: ReturnType<typeof makeLocation>[]) {
  await taskCallback({ data: { locations }, error: null })
}

/** i초 시점 북향 정속(3.333m/s) 위치 */
function northbound(i: number, overrides: Partial<Parameters<typeof makeLocation>[0]> = {}) {
  return makeLocation({
    timestamp: T0 + i * 1000,
    latitude: 37.5 + ((1000 / 300) * i) / 111_320,
    ...overrides,
  })
}

describe("location.task v3 경로", () => {
  let samples: RawRunData[]
  let unsubscribe: () => void

  beforeEach(() => {
    sharedSensorStore.reset()
    joinedState.reset()
    ;(getStepCountAsync as jest.Mock).mockResolvedValue({ steps: 0 })
    samples = []
    unsubscribe = joinedState.subscribe((s) => samples.push(s))
  })

  afterEach(() => {
    unsubscribe()
  })

  it("거부된 픽스는 방출되지 않고 센서 스토어에도 push되지 않는다", async () => {
    await deliver([northbound(0), northbound(1)])
    // accuracy 60m → 하드 거부
    await deliver([northbound(2, { accuracy: 60 })])
    await deliver([northbound(3)])

    expect(samples).toHaveLength(3)
    expect(samples.map((s) => s.timestamp)).toEqual([
      T0,
      T0 + 1000,
      T0 + 3000,
    ])
    // 스토어 마지막 항목도 거부 픽스가 아닌 마지막 수용 픽스
    expect(sharedSensorStore.locations.last()?.timestamp).toBe(T0 + 3000)
    expect(sharedSensorStore.locations.last()?.accuracy).toBe(5)
  })

  it("타임스탬프 역전(스테일 재배달) 픽스는 조용히 드롭된다", async () => {
    await deliver([northbound(0), northbound(1), northbound(2)])
    // 이전 픽스 재배달 (배치 경계 역전)
    await deliver([northbound(1)])
    await deliver([northbound(3)])

    expect(samples).toHaveLength(4)
    const total = samples.at(-1)!.engine!.totalDistanceM
    // 역전 픽스가 거리를 오염시키지 않음 (3초 × 3.333 ≈ 10m 스케일)
    expect(total).toBeLessThan(15)
  })

  it("engine 스냅샷이 실리고 top-level lat/lng는 raw를 유지한다", async () => {
    // 정상 이동(3.33m) + 1m 노이즈 — 물리 게이트는 통과하되 KF가 스무딩할 수준
    const noisyLat = 37.5 + (1000 / 300 + 1.0) / 111_320
    await deliver([northbound(0)])
    await deliver([makeLocation({ timestamp: T0 + 1000, latitude: noisyLat })])

    const sample = samples.at(-1)!
    expect(sample.engine).toBeDefined()
    expect(sample.engine!.totalDistanceM).toBeGreaterThanOrEqual(0)
    // top-level은 관측치 그대로 (코스 판정 계약)
    expect(sample.latitude).toBe(noisyLat)
    // KF 필터 위치는 engine 메타에 별도 존재
    expect(sample.engine!.filteredLatitude).not.toBe(sample.latitude)
    expect(sample.raw.latitude).toBe(noisyLat)
  })

  it("페도미터 데이터가 전혀 없으면 sample.steps는 null이다", async () => {
    await deliver([northbound(0), northbound(1)])
    expect(samples.at(-1)!.steps).toBeNull()
  })

  it("페도미터 샘플이 있으면 deltaSteps에 v2 시맨틱 증분이 실린다", async () => {
    sharedSensorStore.pushSteps({ steps: 10, timestamp: T0 })
    await deliver([northbound(0)])
    sharedSensorStore.pushSteps({ steps: 13, timestamp: T0 + 1000 })
    await deliver([northbound(1)])

    expect(samples[0].steps?.deltaSteps).toBe(10)
    expect(samples[1].steps?.deltaSteps).toBe(3)
    expect(samples[1].steps?.totalSteps).toBe(13)
  })

  it("연속 물리 게이트 거부 3회 후 재초기화 스냅샷을 방출한다 (데드엔드 방지)", async () => {
    for (let i = 0; i < 5; i++) {
      await deliver([northbound(i)])
    }
    expect(samples).toHaveLength(5)

    // 1초에 ~1.1km 점프 (물리적 불가능) × 3연속
    for (let i = 5; i < 8; i++) {
      await deliver([
        makeLocation({ timestamp: T0 + i * 1000, latitude: 37.51 }),
      ])
    }

    // 앞 2회는 거부(방출 없음), 3회째는 재초기화로 수용·방출
    expect(samples).toHaveLength(6)
    const reinit = samples.at(-1)!
    expect(reinit.latitude).toBe(37.51)
    // 점프 거리는 거리로 인정되지 않음
    const before = samples[4].engine!.totalDistanceM
    expect(reinit.engine!.totalDistanceM).toBeCloseTo(before, 5)
  })
})
