/**
 * 실기기형 열화 조건 리플레이 (SA-1)
 *
 * 기존 합성 트레이스는 speed·heading이 정답값이고 걸음 샘플이 매 틱 최신이라,
 * 그 위에서만 맞춘 보정이 실기기에서 역효과를 내도 잡지 못했다.
 * - 좌표 지터 + Doppler 되보정 → 거리 +13~14% (보정 제거로 해결)
 * - 걸음 샘플 배달 간격을 "걸음 없음"으로 읽음 → 속도값 없을 때 거리 -70%대
 *   (location.task의 STEP_SILENCE_MS 시맨틱으로 해결)
 * 여기서는 속도·방향 노이즈, 속도 무효, 위치 지터, 수 초 간격 페도미터를 넣고
 * location.task → reducer 전체 경로로 거리를 검증한다.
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

// 태스크 등록 (side effect)
import "@/src/features/run/task/location.task"

import {
  generateTrace,
  replayThroughTask,
  runThroughReducer,
  SyntheticTrace,
  TraceOptions,
  TraceSegment,
} from "./harness"

const taskCallback = (TaskManager.defineTask as jest.Mock).mock
  .calls[0][1] as (body: { data: unknown; error: unknown }) => Promise<void>

const PACE_5_00 = 1000 / 300

async function replay(trace: SyntheticTrace) {
  ;(getStepCountAsync as jest.Mock).mockImplementation(
    (start: Date, end: Date) =>
      Promise.resolve({
        steps: trace.stepsBetween(start.getTime(), end.getTime()),
      })
  )
  const samples = await replayThroughTask(taskCallback, trace)
  return { samples, ...runThroughReducer(samples) }
}

function resetStores() {
  sharedSensorStore.reset()
  joinedState.reset()
  ;(getStepCountAsync as jest.Mock).mockReset()
}

/** 여러 seed의 거리 오차(%)를 모은다 — 한 seed의 운에 기대지 않도록 */
async function distanceErrorsPct(
  segments: TraceSegment[],
  options: TraceOptions,
  seeds = [11, 23, 37]
): Promise<number[]> {
  const errors: number[] = []
  for (const seed of seeds) {
    resetStores()
    const trace = generateTrace(segments, { ...options, seed })
    const { ctx } = await replay(trace)
    errors.push(
      ((ctx.stats.totalDistanceM - trace.trueDistanceM) / trace.trueDistanceM) *
        100
    )
  }
  return errors
}

const CITY_LOOP: TraceSegment[] = [
  { type: "run", durationSec: 180, speedMps: PACE_5_00 },
  { type: "run", durationSec: 60, speedMps: PACE_5_00, turnRadiusM: 40 },
  { type: "stop", durationSec: 45 },
  { type: "run", durationSec: 180, speedMps: PACE_5_00 },
]

/** 개활지 현실 조건: 속도 노이즈, 방향 노이즈, 위치 지터 1m, 페도미터 3초 간격 */
const OPEN_SKY: TraceOptions = {
  noiseSigmaM: 2.5,
  noiseRho: 0.9,
  whiteNoiseM: 1,
  speedNoiseSigmaMps: 0.25,
  headingNoiseDeg: 8,
  pedometerIntervalSec: 3,
  pedometerOnlyOnChange: true,
}

describe("실기기형 열화 조건", () => {
  beforeEach(resetStores)

  it("개활지 현실 조건(속도·방향 노이즈, 지터 1m, 페도 3초): 거리 ±3%", async () => {
    const errors = await distanceErrorsPct(CITY_LOOP, OPEN_SKY)
    for (const e of errors) expect(Math.abs(e)).toBeLessThan(3)
  })

  it("위치 지터가 커도(2m) 거리가 부풀지 않는다: +3% 미만", async () => {
    // 제거한 Doppler 되보정은 이 조건에서 거리를 +14% 부풀렸다
    const errors = await distanceErrorsPct(CITY_LOOP, {
      ...OPEN_SKY,
      whiteNoiseM: 2,
    })
    for (const e of errors) {
      expect(e).toBeLessThan(3)
      expect(e).toBeGreaterThan(-3)
    }
  })

  it("도심(지터 1.5m, 속도 무효 20%, acc 10m): 거리 ±5%", async () => {
    const errors = await distanceErrorsPct(CITY_LOOP, {
      noiseSigmaM: 5,
      noiseRho: 0.95,
      accuracyM: 10,
      whiteNoiseM: 1.5,
      speedNoiseSigmaMps: 0.4,
      headingNoiseDeg: 12,
      speedInvalidProb: 0.2,
      pedometerIntervalSec: 3,
      pedometerOnlyOnChange: true,
    })
    for (const e of errors) expect(Math.abs(e)).toBeLessThan(5)
  })

  it("속도값 없음 + 페도 3초 간격: 배달 빈틈을 정지로 읽지 않는다 (거리 ±3%)", async () => {
    // 빈틈을 "걸음 0"으로 읽던 이전 시맨틱에서는 -74%
    const errors = await distanceErrorsPct(CITY_LOOP, {
      ...OPEN_SKY,
      speedInvalidProb: 1,
    })
    for (const e of errors) expect(Math.abs(e)).toBeLessThan(3)
  })

  it("걷기(1.4m/s) + 속도값 없음 + 페도 3초 간격: 거리 ±8%", async () => {
    // 이전 시맨틱에서는 -68%
    const errors = await distanceErrorsPct(
      [
        { type: "run", durationSec: 300, speedMps: 1.4, cadenceSpm: 110 },
        { type: "stop", durationSec: 45 },
        { type: "run", durationSec: 300, speedMps: 1.4, cadenceSpm: 110 },
      ],
      { ...OPEN_SKY, speedInvalidProb: 1 }
    )
    for (const e of errors) expect(Math.abs(e)).toBeLessThan(8)
  })

  it("속도값 없음 + 정지 중 페도 침묵(iOS) + 저품질 GPS 60초: 유령 거리 20m 미만", async () => {
    // 걸음 침묵을 STEP_SILENCE_MS(4초) 뒤에야 정지 증거로 쓰므로, Doppler도 걸음도
    // 없는 최악 조건에서는 정지 판정이 몇 초 늦다(실측 ~13.5m). 달리는 중 거리를
    // 지우지 않기 위한 의도된 대가다.
    const trace = generateTrace(
      [
        { type: "run", durationSec: 120, speedMps: PACE_5_00 },
        { type: "stop", durationSec: 60 },
        { type: "run", durationSec: 120, speedMps: PACE_5_00 },
      ],
      { ...OPEN_SKY, noiseSigmaM: 4, accuracyM: 12, speedInvalidProb: 1 }
    )
    const { samples, statsSeries } = await replay(trace)

    const t0 = trace.locations[0].timestamp - 1000
    const statsAtSec = (sec: number) => {
      const idx = samples.findIndex((s) => s.timestamp >= t0 + sec * 1000)
      return statsSeries[idx]
    }
    const phantom = statsAtSec(180).totalDistanceM - statsAtSec(120).totalDistanceM
    expect(phantom).toBeLessThan(20)
  })
})
