/**
 * 러닝 상태 전이 × v3 엔진 통합 시나리오
 *
 * 엔진은 러닝 상태(일시정지 등)를 모르고 태스크에서 계속 누적한다.
 * reducer 라우팅(pausedBuffer/mutedBuffer/postCompleteBuffer)과
 * stats 어댑터의 zeroDt 앵커 갱신이 결합해, 비러닝 구간의 이동이
 * 기록(거리/시간/고도)에서 정확히 배제되는지 실제 파이프라인
 * (location.task → 엔진 → reducer)으로 검증한다.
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

import type { RunAction } from "@/src/features/run/context/actions"
import type { RunContext } from "@/src/features/run/context/context"
import { runReducer } from "@/src/features/run/context/reducer"
import { joinedState } from "@/src/features/run/store/joinedState"
import { sharedSensorStore } from "@/src/features/run/store/sensorStore"
import type { RawRunData } from "@/src/features/run/types"

import "@/src/features/run/task/location.task"

import { generateTrace, replayThroughTask, SyntheticTrace } from "../replay/harness"

const taskCallback = (TaskManager.defineTask as jest.Mock).mock
  .calls[0][1] as (body: { data: unknown; error: unknown }) => Promise<void>

const PACE_5_00 = 1000 / 300

/** 5분(300샘플) 정속 트레이스를 실제 태스크로 재생해 엔진 샘플을 수집 */
async function collectSamples(): Promise<RawRunData[]> {
  sharedSensorStore.reset()
  joinedState.reset()
  ;(getStepCountAsync as jest.Mock).mockReset()

  const trace: SyntheticTrace = generateTrace([
    { type: "run", durationSec: 300, speedMps: PACE_5_00 },
  ])
  ;(getStepCountAsync as jest.Mock).mockImplementation(
    (start: Date, end: Date) =>
      Promise.resolve({
        steps: trace.stepsBetween(start.getTime(), end.getTime()),
      })
  )
  return replayThroughTask(taskCallback, trace)
}

function start(mode: "SOLO" | "COURSE"): RunContext {
  return runReducer(undefined, {
    type: "START",
    payload: { sessionId: "engine-flow", mode },
  } as RunAction)
}

function accept(ctx: RunContext, samples: RawRunData[]): RunContext {
  return samples.reduce(
    (acc, sample) =>
      runReducer(acc, { type: "ACCEPT_SAMPLE", payload: { sample } }),
    ctx
  )
}

describe("상태 전이 × v3 엔진 통합", () => {
  it("일시정지 중 이동(60초)은 거리·시간에 포함되지 않는다", async () => {
    const samples = await collectSamples()
    expect(samples).toHaveLength(300)

    let ctx = start("SOLO")
    ctx = accept(ctx, samples.slice(0, 120))
    const distBeforePause = ctx.stats.totalDistanceM

    ctx = runReducer(ctx, { type: "PAUSE_USER" } as RunAction)
    ctx = accept(ctx, samples.slice(120, 180)) // 일시정지 중에도 사용자는 이동
    // pausedBuffer 구간은 stats 불변
    expect(ctx.stats.totalDistanceM).toBe(distBeforePause)

    ctx = runReducer(ctx, { type: "RESUME" } as RunAction)
    ctx = accept(ctx, samples.slice(180, 300))

    // 이동 시간 240초 × 3.333m/s = 800m (일시정지 60초 ≈ 200m는 배제)
    expect(ctx.stats.totalDistanceM).toBeGreaterThan(760)
    expect(ctx.stats.totalDistanceM).toBeLessThan(830)
    // 경과 시간도 일시정지 배제 (~238초: 첫 샘플/재개 zeroDt 경계 2초 제외)
    expect(ctx.stats.totalTimeMs).toBeGreaterThan(232_000)
    expect(ctx.stats.totalTimeMs).toBeLessThan(242_000)
    // 일시정지 샘플은 재개 시 mainTimeline으로 병합됨 (raw 로그 연속성)
    expect(ctx.mainTimeline).toHaveLength(300)
    // 평균 페이스는 배제된 총량 기준으로 일관 (약 300초/km 근방)
    expect(ctx.stats.avgPaceSecPerKm).toBeGreaterThan(280)
    expect(ctx.stats.avgPaceSecPerKm).toBeLessThan(320)
  })

  it("코스 READY(출발 전 워밍업) 구간은 기록에서 배제된다", async () => {
    const samples = await collectSamples()

    let ctx = start("COURSE")
    expect(ctx.status).toBe("READY")

    // 출발선 도달 전 60초 이동 (mutedBuffer)
    ctx = accept(ctx, samples.slice(0, 60))
    expect(ctx.stats.totalDistanceM).toBe(0)
    expect(ctx.telemetries).toHaveLength(0)

    ctx = runReducer(ctx, { type: "ONCOURSE" } as RunAction)
    expect(ctx.status).toBe("RUNNING")
    ctx = accept(ctx, samples.slice(60, 300))

    // 240초 × 3.333 = 800m (워밍업 ≈200m 배제)
    expect(ctx.stats.totalDistanceM).toBeGreaterThan(760)
    expect(ctx.stats.totalDistanceM).toBeLessThan(830)
    expect(ctx.stats.totalTimeMs).toBeGreaterThan(232_000)
    expect(ctx.stats.totalTimeMs).toBeLessThan(242_000)
  })

  it("완주 대기(COMPLETION_PENDING) 구간은 배제되고 EXTEND로 이어달리기가 된다", async () => {
    const samples = await collectSamples()

    let ctx = start("SOLO")
    ctx = accept(ctx, samples.slice(0, 120))
    const distAtComplete = ctx.stats.totalDistanceM
    const telemetryCountAtComplete = ctx.telemetries.length

    ctx = runReducer(ctx, { type: "COMPLETE" } as RunAction)
    ctx = accept(ctx, samples.slice(120, 180)) // 대기 중 이동
    expect(ctx.stats.totalDistanceM).toBe(distAtComplete)

    ctx = runReducer(ctx, { type: "EXTEND" } as RunAction)
    expect(ctx.status).toBe("RUNNING_EXTENDED")

    // 대기 구간 텔레메트리는 isRunning=false + 거리 carry-forward로 기록됨
    expect(ctx.telemetries).toHaveLength(telemetryCountAtComplete + 60)
    const pendingTelemetry = ctx.telemetries.at(-1)
    expect(pendingTelemetry?.isRunning).toBe(false)
    expect(pendingTelemetry?.dist).toBeCloseTo(
      ctx.telemetries[telemetryCountAtComplete - 1].dist,
      2
    )

    ctx = accept(ctx, samples.slice(180, 300))

    expect(ctx.stats.totalDistanceM).toBeGreaterThan(760)
    expect(ctx.stats.totalDistanceM).toBeLessThan(830)
    expect(ctx.stats.totalTimeMs).toBeGreaterThan(232_000)
    expect(ctx.stats.totalTimeMs).toBeLessThan(242_000)
  })
})
