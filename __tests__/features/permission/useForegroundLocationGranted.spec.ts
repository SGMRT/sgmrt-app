import { act, renderHook, waitFor } from "@testing-library/react-native"
import { AppState, AppStateStatus } from "react-native"

const mockGetFg = jest.fn()
jest.mock("expo-location", () => ({
  getForegroundPermissionsAsync: (...a: unknown[]) => mockGetFg(...a),
}))

import { useForegroundLocationGranted } from "@/src/features/permission/useForegroundLocationGranted"
import { useLocationPermissionStore } from "@/src/store/locationPermission"

describe("useForegroundLocationGranted", () => {
  let appStateHandler: ((s: AppStateStatus) => void) | undefined
  const remove = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    useLocationPermissionStore.setState({ foregroundGranted: false })
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      appStateHandler = handler as (s: AppStateStatus) => void
      return { remove } as unknown as ReturnType<typeof AppState.addEventListener>
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it("마운트할 때 권한을 확인해 돌려준다", async () => {
    mockGetFg.mockResolvedValue({ status: "granted" })

    const { result } = await renderHook(() => useForegroundLocationGranted())

    await waitFor(() => expect(result.current).toBe(true))
  })

  it("설정에서 바꾸고 돌아오면 다시 확인한다", async () => {
    mockGetFg.mockResolvedValue({ status: "denied" })
    const { result } = await renderHook(() => useForegroundLocationGranted())
    await waitFor(() => expect(mockGetFg).toHaveBeenCalledTimes(1))
    expect(result.current).toBe(false)

    mockGetFg.mockResolvedValue({ status: "granted" })
    await act(async () => {
      appStateHandler?.("active")
    })

    await waitFor(() => expect(result.current).toBe(true))
  })

  it("화면을 떠나면 앱 상태 구독을 푼다", async () => {
    mockGetFg.mockResolvedValue({ status: "granted" })
    const { unmount } = await renderHook(() => useForegroundLocationGranted())

    await unmount()

    expect(remove).toHaveBeenCalled()
  })
})
