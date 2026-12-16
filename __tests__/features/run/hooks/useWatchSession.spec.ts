import { act, renderHook, waitFor } from "@testing-library/react-native"
import * as watch from "@/modules/expo-watch-module"
import {
  useWatchControl,
  useWatchSession,
  WATCH_SYNC_INTERVAL_MS,
} from "@/src/features/run/hooks/useWatchSession"
import { initialRunContext } from "@/src/features/run/context/reducer"
import { captureError } from "@/src/utils/sentryTools"
import type { RunContext } from "@/src/features/run/context/context"
import type { RunStatus } from "@/src/features/run/types"

let controlListener: ((action: "pause" | "resume" | "stop") => void) | null = null

jest.mock("@/modules/expo-watch-module", () => ({
  nowIso: () => "2026-01-01T00:00:00.000Z",
  startWatchWorkout: jest.fn(),
  pauseWatch: jest.fn(() => true),
  resumeWatch: jest.fn(() => true),
  stopWatch: jest.fn(() => true),
  syncWatch: jest.fn(),
  onWatchControl: jest.fn((cb) => {
    controlListener = cb
    return { remove: jest.fn(() => (controlListener = null)) }
  }),
}))

jest.mock("@/src/utils/sentryTools", () => ({
  captureError: jest.fn(),
  ERROR_PRIORITY: { LOW: "low", MEDIUM: "medium" },
}))

const ctx = (status: RunStatus, distanceM = 0): RunContext => ({
  ...initialRunContext,
  status,
  stats: { ...initialRunContext.stats, totalDistanceM: distanceM },
  liveActivity: { ...initialRunContext.liveActivity, startedAtMs: Date.now() - 60_000 },
})

const render = (c: RunContext) =>
  renderHook(({ c }) => useWatchSession(c), { initialProps: { c } })

/** 러닝을 시작해 워치를 붙인다 */
async function startLinked(result: "started" | "unavailable" = "started") {
  ;(watch.startWatchWorkout as jest.Mock).mockResolvedValue(result)
  const hook = await render(ctx("IDLE"))
  await hook.rerender({ c: ctx("RUNNING") })
  await waitFor(() => expect(watch.startWatchWorkout).toHaveBeenCalledTimes(1))
  await act(async () => {})
  return hook
}

describe("useWatchSession", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    controlListener = null
  })

  it("러닝이 시작되면 워치 앱을 한 번만 띄운다", async () => {
    const { rerender } = await startLinked()
    await rerender({ c: ctx("RUNNING", 120) })

    expect(watch.startWatchWorkout).toHaveBeenCalledTimes(1)
  })

  it("일시정지·재개·종료를 워치에 알린다", async () => {
    const { rerender } = await startLinked()

    await rerender({ c: ctx("PAUSED_USER") })
    expect(watch.pauseWatch).toHaveBeenCalledTimes(1)

    await rerender({ c: ctx("RUNNING") })
    expect(watch.resumeWatch).toHaveBeenCalledTimes(1)

    await rerender({ c: ctx("STOPPED") })
    expect(watch.stopWatch).toHaveBeenCalledTimes(1)
  })

  it("코스 완주 대기는 일시정지로, 이어 달리기는 재개로 알린다", async () => {
    const { rerender } = await startLinked()

    await rerender({ c: ctx("COMPLETION_PENDING") })
    await rerender({ c: ctx("RUNNING_EXTENDED") })

    expect(watch.pauseWatch).toHaveBeenCalledTimes(1)
    expect(watch.resumeWatch).toHaveBeenCalledTimes(1)
  })

  it("워치가 없으면 오류 없이 빠지고 이후 명령을 보내지 않는다", async () => {
    const { rerender } = await startLinked("unavailable")

    await rerender({ c: ctx("PAUSED_USER") })
    await rerender({ c: ctx("STOPPED") })

    expect(watch.pauseWatch).not.toHaveBeenCalled()
    expect(watch.stopWatch).not.toHaveBeenCalled()
    expect(captureError).not.toHaveBeenCalled()
  })

  it("워치를 깨우지 못한 실패만 낮은 우선순위로 포집한다", async () => {
    ;(watch.startWatchWorkout as jest.Mock).mockRejectedValue(new Error("boom"))
    const { rerender } = await render(ctx("IDLE"))
    await rerender({ c: ctx("RUNNING") })

    await waitFor(() =>
      expect(captureError).toHaveBeenCalledWith(
        "watch.start",
        expect.any(Error),
        expect.anything(),
        expect.objectContaining({ where: "watch" }),
        "low"
      )
    )
    await rerender({ c: ctx("PAUSED_USER") })
    expect(watch.pauseWatch).not.toHaveBeenCalled()
  })

  it("붙은 동안 폰의 거리·시간을 주기적으로 워치에 보낸다", async () => {
    jest.useFakeTimers()
    try {
      const { rerender } = await startLinked()
      await rerender({ c: ctx("RUNNING", 320) })
      ;(watch.syncWatch as jest.Mock).mockClear()

      await act(async () => {
        jest.advanceTimersByTime(WATCH_SYNC_INTERVAL_MS)
      })

      expect(watch.syncWatch).toHaveBeenCalledWith(
        expect.objectContaining({ distanceM: 320, paused: false })
      )
      const sent = (watch.syncWatch as jest.Mock).mock.calls[0][0]
      expect(sent.elapsedSec).toBeGreaterThanOrEqual(59)
    } finally {
      jest.useRealTimers()
    }
  })
})

describe("useWatchControl", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    controlListener = null
  })

  it("워치에서 누른 조작을 화면의 처리로 넘긴다", async () => {
    const handlers = { onPause: jest.fn(), onResume: jest.fn(), onStop: jest.fn() }
    await renderHook(() => useWatchControl(handlers))

    controlListener?.("pause")
    controlListener?.("resume")
    controlListener?.("stop")

    expect(handlers.onPause).toHaveBeenCalledTimes(1)
    expect(handlers.onResume).toHaveBeenCalledTimes(1)
    expect(handlers.onStop).toHaveBeenCalledTimes(1)
  })

  it("화면이 사라지면 듣기를 멈춘다", async () => {
    const { unmount } = await renderHook(() =>
      useWatchControl({ onPause: jest.fn(), onResume: jest.fn(), onStop: jest.fn() })
    )
    await unmount()

    expect(controlListener).toBeNull()
  })
})
