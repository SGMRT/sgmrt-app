/**
 * 배달 주기·품질 강건성 검증
 *
 * GPS 픽스의 "배달 방식"(주기, 지터, 배치)과 "품질"(accuracy, 무효 속도)이
 * 달라져도 측정 결과가 불변해야 한다. v2의 델타 소모 구조는 서브초 배달에서
 * 거리를 영구 유실했고(2Hz -45%), 저품질 GPS 정지에서 유령 거리를 만들었다.
 * v3 엔진의 구조적 보장(총량 소유권 단일화, 속도 적분)을 CI로 강제한다.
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
  captureError: jest.fn(),
  ERROR_PRIORITY: { HIGH: "high", MEDIUM: "medium", LOW: "low" },
}))

import { joinedState } from "@/src/features/run/store/joinedState"
import { sharedSensorStore } from "@/src/features/run/store/sensorStore"

// 태스크 등록 (side effect)
import "@/src/features/run/task/location.task"

import {
  generateJitterTrace,
  generateTrace,
  mulberry32,
  ReplayOptions,
  replayThroughTask,
  runThroughReducer,
  SyntheticTrace,
} from "./harness"

const taskCallback = (TaskManager.defineTask as jest.Mock).mock
  .calls[0][1] as (body: { data: unknown; error: unknown }) => Promise<void>

/** 5:00/km 페이스 = 3.333 m/s */
const PACE_5_00 = 1000 / 300

async function replay(trace: SyntheticTrace, options?: ReplayOptions) {
  ;(getStepCountAsync as jest.Mock).mockImplementation(
    (start: Date, end: Date) =>
      Promise.resolve({
        steps: trace.stepsBetween(start.getTime(), end.getTime()),
      })
  )

  const samples = await replayThroughTask(taskCallback, trace, options)
  return runThroughReducer(samples)
}

function resetStores() {
  sharedSensorStore.reset()
  joinedState.reset()
  ;(getStepCountAsync as jest.Mock).mockReset()
}

describe("배달 주기·품질 강건성", () => {
  beforeEach(resetStores)

  it("2Hz 배달(서브초 간격): 직선 1km 거리 ±2%, 평균 페이스 ±10초/km", async () => {
    const trace = generateTrace(
      [{ type: "run", durationSec: 300, speedMps: PACE_5_00 }],
      { hz: 2 }
    )
    expect(trace.trueDistanceM).toBeCloseTo(1000, 0)

    const { ctx } = await replay(trace)

    expect(ctx.stats.totalDistanceM).toBeGreaterThan(980)
    expect(ctx.stats.totalDistanceM).toBeLessThan(1020)
    expect(ctx.stats.avgPaceSecPerKm).toBeGreaterThan(290)
    expect(ctx.stats.avgPaceSecPerKm).toBeLessThan(310)
  })

  it("지터 배달(0.7s/1.3s 교대, 평균 1Hz): 직선 1km 거리 ±2%", async () => {
    const trace = generateJitterTrace(
      [{ type: "run", durationSec: 300, speedMps: PACE_5_00 }],
      [700, 1300]
    )
    expect(trace.trueDistanceM).toBeCloseTo(1000, 0)

    const { ctx } = await replay(trace)

    expect(ctx.stats.totalDistanceM).toBeGreaterThan(980)
    expect(ctx.stats.totalDistanceM).toBeLessThan(1020)
    expect(ctx.stats.avgPaceSecPerKm).toBeGreaterThan(290)
    expect(ctx.stats.avgPaceSecPerKm).toBeLessThan(310)
  })

  it("배치 배달(25개/콜백): 1개/콜백 배달과 총거리 동일 (±0.1%)", async () => {
    const segments: Parameters<typeof generateTrace>[0] = [
      { type: "run", durationSec: 300, speedMps: PACE_5_00 },
    ]

    const single = await replay(generateTrace(segments))
    resetStores()
    const batched = await replay(generateTrace(segments), { batchSize: 25 })

    const singleDist = single.ctx.stats.totalDistanceM
    const batchedDist = batched.ctx.stats.totalDistanceM
    expect(Math.abs(batchedDist - singleDist)).toBeLessThan(
      singleDist * 0.001 + 0.01
    )
  })

  it("저품질 GPS(acc 12m) + iOS 무효 속도(-1) 정지 60초: 유령 거리 5m 미만", async () => {
    const trace = generateTrace(
      [
        { type: "run", durationSec: 120, speedMps: PACE_5_00 },
        { type: "stop", durationSec: 60 },
        { type: "run", durationSec: 120, speedMps: PACE_5_00 },
      ],
      { noiseSigmaM: 4, noiseRho: 0.9, accuracyM: 12 }
    )
    // iOS는 정지 시 speed=-1(무효)을 흔히 보고한다
    for (const loc of trace.locations) {
      if (loc.coords.speed === 0) loc.coords.speed = -1
    }

    ;(getStepCountAsync as jest.Mock).mockImplementation(
      (start: Date, end: Date) =>
        Promise.resolve({
          steps: trace.stepsBetween(start.getTime(), end.getTime()),
        })
    )
    const samples = await replayThroughTask(taskCallback, trace)
    const { ctx, statsSeries } = runThroughReducer(samples)

    // 인덱스가 아닌 타임스탬프로 정지 창을 잡는다 — 게이트 거부로 샘플이
    // 빠지면 인덱스 창이 재출발 구간까지 밀려 유령 거리가 과대 측정된다
    const t0 = trace.locations[0].timestamp - 1000
    const statsAtSec = (sec: number) => {
      const idx = samples.findIndex((s) => s.timestamp >= t0 + sec * 1000)
      return statsSeries[idx]
    }
    const distBeforeStop = statsAtSec(120).totalDistanceM
    const distAfterStop = statsAtSec(180).totalDistanceM
    const phantomDist = distAfterStop - distBeforeStop

    expect(phantomDist).toBeLessThan(5)
    // 총거리는 실제 이동 거리(800m) 대비 ±5% (저품질 노이즈 감안)
    expect(ctx.stats.totalDistanceM).toBeGreaterThan(760)
    expect(ctx.stats.totalDistanceM).toBeLessThan(840)
  })

  it("accuracy 30m 회랑(도심 협곡) 120초: 거리 측정이 동결되지 않는다", async () => {
    const trace = generateTrace(
      [
        { type: "run", durationSec: 60, speedMps: PACE_5_00 },
        { type: "run", durationSec: 120, speedMps: PACE_5_00 },
        { type: "run", durationSec: 60, speedMps: PACE_5_00 },
      ],
      { noiseSigmaM: 3, noiseRho: 0.95, accuracyM: 5 }
    )
    // 가운데 120초 구간을 accuracy 30m로 열화 (v2 하드컷 20m 초과)
    for (const loc of trace.locations) {
      const t = (loc.timestamp - trace.locations[0].timestamp) / 1000
      if (t >= 60 && t < 180) loc.coords.accuracy = 30
    }

    const { statsSeries, ctx } = await replay(trace)

    // 열화 구간(60s~180s) 동안에도 거리가 누적되어야 함 (true 400m)
    const distAtDegradeStart = statsSeries[59].totalDistanceM
    const distAtDegradeEnd = statsSeries[179].totalDistanceM
    const degradedGain = distAtDegradeEnd - distAtDegradeStart

    expect(degradedGain).toBeGreaterThan(340)
    expect(degradedGain).toBeLessThan(460)
    // 총거리 (true 800m) ±5%
    expect(ctx.stats.totalDistanceM).toBeGreaterThan(760)
    expect(ctx.stats.totalDistanceM).toBeLessThan(840)
  })

  it("중복·스테일 재배달 픽스는 결과를 오염시키지 않는다 (클린 대비 동일)", async () => {
    const segments: Parameters<typeof generateTrace>[0] = [
      { type: "run", durationSec: 300, speedMps: PACE_5_00 },
    ]

    const clean = await replay(generateTrace(segments))
    const cleanDist = clean.ctx.stats.totalDistanceM

    resetStores()
    // 동일 시드 트레이스에 (a) 같은 픽스 즉시 중복, (b) 이전 픽스 재배달 삽입
    const dirty = generateTrace(segments)
    dirty.locations.splice(201, 0, { ...dirty.locations[200] })
    dirty.locations.splice(155, 0, { ...dirty.locations[145] })
    const dirtyResult = await replay(dirty)

    // 거부 픽스는 상태를 변경하지 않으므로 총거리가 정확히 같아야 함
    expect(dirtyResult.ctx.stats.totalDistanceM).toBeCloseTo(cleanDist, 3)
    // 방출 샘플 수도 클린과 동일 (오염 픽스 2개는 미방출)
    expect(dirtyResult.ctx.mainTimeline).toHaveLength(
      clean.ctx.mainTimeline.length
    )
  })

  it("Doppler 간헐 드롭아웃(speed/course=-1, 30%): 거리 ±3%", async () => {
    const trace = generateTrace([
      { type: "run", durationSec: 300, speedMps: PACE_5_00 },
    ])
    const rng = mulberry32(7)
    for (const loc of trace.locations) {
      if (rng() < 0.3) {
        loc.coords.speed = -1
        loc.coords.heading = -1
      }
    }

    const { ctx } = await replay(trace)

    expect(ctx.stats.totalDistanceM).toBeGreaterThan(970)
    expect(ctx.stats.totalDistanceM).toBeLessThan(1030)
    expect(ctx.stats.avgPaceSecPerKm).toBeGreaterThan(285)
    expect(ctx.stats.avgPaceSecPerKm).toBeLessThan(315)
  })

  it("property: 동일 경로 × 배달 패턴 4종(1Hz/2Hz/지터/배치)의 총거리 편차 ±1%", async () => {
    const segments: Parameters<typeof generateTrace>[0] = [
      { type: "run", durationSec: 300, speedMps: PACE_5_00 },
    ]
    const options = { noiseSigmaM: 1.5, noiseRho: 0.95 }

    const results: number[] = []

    const oneHz = await replay(generateTrace(segments, options))
    results.push(oneHz.ctx.stats.totalDistanceM)

    resetStores()
    const twoHz = await replay(generateTrace(segments, { ...options, hz: 2 }))
    results.push(twoHz.ctx.stats.totalDistanceM)

    resetStores()
    const jitter = await replay(
      generateJitterTrace(segments, [700, 1300], options)
    )
    results.push(jitter.ctx.stats.totalDistanceM)

    resetStores()
    const batched = await replay(generateTrace(segments, options), {
      batchSize: 25,
    })
    results.push(batched.ctx.stats.totalDistanceM)

    const mean = results.reduce((a, b) => a + b, 0) / results.length
    for (const dist of results) {
      expect(Math.abs(dist - mean)).toBeLessThan(mean * 0.01)
    }
  })
})
