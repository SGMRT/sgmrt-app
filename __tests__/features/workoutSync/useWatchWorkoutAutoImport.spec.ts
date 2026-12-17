import { renderHook, waitFor } from "@testing-library/react-native"
import { AppState } from "react-native"
import { useWatchWorkoutAutoImport } from "@/src/features/workoutSync/hooks/useWatchWorkoutAutoImport"
import { hasAskedHealthKit } from "@/src/features/permission/useAppPermissions"
import { buildWatchRun, findWatchWorkouts } from "@/src/features/workoutSync/watchWorkouts"
import { localWorkoutSyncStore } from "@/src/store/workoutSyncStore"
import { saveRunning } from "@/src/utils/runUtils"

jest.mock("@/src/features/permission/useAppPermissions", () => ({
  hasAskedHealthKit: jest.fn(),
}))
jest.mock("@/src/features/workoutSync/watchWorkouts", () => ({
  findWatchWorkouts: jest.fn(),
  buildWatchRun: jest.fn(),
}))
jest.mock("@/src/utils/runUtils", () => ({
  saveRunning: jest.fn(),
}))
jest.mock("@/src/utils/sentryTools", () => ({
  captureError: jest.fn(),
  ERROR_PRIORITY: { LOW: "low" },
}))

const run = (id: string) => ({
  workoutId: id,
  startedAt: new Date(),
  telemetries: [],
  rawData: [],
  userDashboardData: { totalDistance: 1000 },
  thumbnailUri: null,
  runTime: 300,
  isPublic: true,
  skipHealthKit: true,
})

function setup() {
  const captureThumbnail = jest.fn().mockResolvedValue("file://thumb.png")
  const onImported = jest.fn()
  const hook = renderHook(() => useWatchWorkoutAutoImport({ captureThumbnail, onImported }))
  return { captureThumbnail, onImported, ...hook }
}

describe("useWatchWorkoutAutoImport", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localWorkoutSyncStore.setState({ importedWorkoutIds: [], autoImportSince: null })
    ;(hasAskedHealthKit as jest.Mock).mockResolvedValue(true)
    ;(saveRunning as jest.Mock).mockResolvedValue({ runningId: 1 })
  })

  it("건강 권한을 묻기 전이면 아무것도 하지 않는다(앱을 열 때 권한 창을 띄우지 않는다)", async () => {
    ;(hasAskedHealthKit as jest.Mock).mockResolvedValue(false)
    setup()
    await waitFor(() => expect(hasAskedHealthKit).toHaveBeenCalled())
    expect(findWatchWorkouts).not.toHaveBeenCalled()
  })

  it("처음 연 때를 기준으로 정하고, 그 뒤 운동을 오래된 것부터 썸네일과 함께 올린다", async () => {
    ;(findWatchWorkouts as jest.Mock).mockResolvedValue([{ uuid: "new" }, { uuid: "old" }])
    ;(buildWatchRun as jest.Mock).mockImplementation((p: { uuid: string }) => Promise.resolve(run(p.uuid)))

    const { onImported } = await setup()

    await waitFor(() => expect(onImported).toHaveBeenCalledWith(2))
    const since = localWorkoutSyncStore.getState().autoImportSince
    expect(since).not.toBeNull()
    expect(findWatchWorkouts).toHaveBeenCalledWith({ excludeIds: [], since: new Date(since as number) })
    expect((saveRunning as jest.Mock).mock.calls.map((c) => c[0].workoutId)).toEqual(["old", "new"])
    expect((saveRunning as jest.Mock).mock.calls[0][0].thumbnailUri).toBe("file://thumb.png")
    expect(localWorkoutSyncStore.getState().importedWorkoutIds).toEqual(["old", "new"])
  })

  it("이미 정한 기준은 바꾸지 않는다", async () => {
    localWorkoutSyncStore.setState({ autoImportSince: 1000 })
    ;(findWatchWorkouts as jest.Mock).mockResolvedValue([])
    await setup()
    await waitFor(() =>
      expect(findWatchWorkouts).toHaveBeenCalledWith({ excludeIds: [], since: new Date(1000) })
    )
  })

  it("저장에 실패한 운동은 옮긴 것으로 치지 않아 다음에 다시 시도한다", async () => {
    ;(findWatchWorkouts as jest.Mock).mockResolvedValue([{ uuid: "a" }])
    ;(buildWatchRun as jest.Mock).mockResolvedValue(run("a"))
    ;(saveRunning as jest.Mock).mockRejectedValue(new Error("network"))

    const { onImported } = await setup()

    await waitFor(() => expect(saveRunning).toHaveBeenCalled())
    expect(onImported).not.toHaveBeenCalled()
    expect(localWorkoutSyncStore.getState().importedWorkoutIds).toEqual([])
  })

  it("옮길 수 없는 운동(짧거나 경로 없음)은 건너뛰고 알리지 않는다", async () => {
    ;(findWatchWorkouts as jest.Mock).mockResolvedValue([{ uuid: "short" }])
    ;(buildWatchRun as jest.Mock).mockResolvedValue(null)

    const { onImported, captureThumbnail } = await setup()

    await waitFor(() => expect(buildWatchRun).toHaveBeenCalled())
    expect(captureThumbnail).not.toHaveBeenCalled()
    expect(saveRunning).not.toHaveBeenCalled()
    expect(onImported).not.toHaveBeenCalled()
  })

  it("앱으로 돌아올 때 다시 확인한다", async () => {
    const listeners: ((s: string) => void)[] = []
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation((_, cb) => {
      listeners.push(cb as (s: string) => void)
      return { remove: jest.fn() } as never
    })
    ;(findWatchWorkouts as jest.Mock).mockResolvedValue([])

    await setup()
    await waitFor(() => expect(findWatchWorkouts).toHaveBeenCalledTimes(1))
    listeners.forEach((cb) => cb("active"))
    await waitFor(() => expect(findWatchWorkouts).toHaveBeenCalledTimes(2))
    spy.mockRestore()
  })
})
