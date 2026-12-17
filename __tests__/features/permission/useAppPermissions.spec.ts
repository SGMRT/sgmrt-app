import { renderHook } from "@testing-library/react-native"
import { Platform } from "react-native"

const AuthorizationRequestStatus = { unknown: 0, shouldRequest: 1, unnecessary: 2 }

const mockHookRequest = jest.fn()
jest.mock("@kingstinct/react-native-healthkit", () => ({
  AuthorizationRequestStatus: { unknown: 0, shouldRequest: 1, unnecessary: 2 },
  // 화면이 막 떴을 때처럼 훅 상태는 아직 읽히지 않은 상태(null)다
  useHealthkitAuthorization: jest.fn(() => [null, mockHookRequest]),
  isHealthDataAvailable: jest.fn(() => true),
  getRequestStatusForAuthorization: jest.fn(),
}))

const mockGetFg = jest.fn()
const mockRequestFg = jest.fn()
jest.mock("expo-location", () => ({
  getForegroundPermissionsAsync: (...a: unknown[]) => mockGetFg(...a),
  requestForegroundPermissionsAsync: (...a: unknown[]) => mockRequestFg(...a),
}))

import {
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  useHealthkitAuthorization,
} from "@kingstinct/react-native-healthkit"
import { useAppPermissions } from "@/src/features/permission/useAppPermissions"
import { useLocationPermissionStore } from "@/src/store/locationPermission"

const getStatus = getRequestStatusForAuthorization as jest.Mock
const available = isHealthDataAvailable as jest.Mock

async function renderPermissions() {
  const { result } = await renderHook(() => useAppPermissions())
  return result.current
}

describe("useAppPermissions — HEALTHKIT", () => {
  const originalOS = Platform.OS

  beforeEach(() => {
    jest.clearAllMocks()
    available.mockReturnValue(true)
    mockHookRequest.mockResolvedValue(AuthorizationRequestStatus.unnecessary)
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true })
  })

  afterAll(() => {
    Object.defineProperty(Platform, "OS", { value: originalOS, configurable: true })
  })

  it("훅 상태가 아직 안 읽혔어도, 묻지 않은 권한이면 묻고 답할 때까지 기다린다", async () => {
    getStatus.mockResolvedValue(AuthorizationRequestStatus.shouldRequest)
    let answer: (v: number) => void = () => {}
    mockHookRequest.mockReturnValue(new Promise((r) => (answer = r)))
    const { request } = await renderPermissions()

    let done = false
    const pending = request("HEALTHKIT").then((res) => {
      done = true
      return res
    })
    await Promise.resolve()
    await Promise.resolve()
    expect(mockHookRequest).toHaveBeenCalledTimes(1)
    expect(done).toBe(false)

    answer(AuthorizationRequestStatus.unnecessary)
    const res = await pending
    expect(res).toMatchObject({ ok: true, requested: true })
  })

  it("훅과 같은 읽기·쓰기 타입으로 상태를 확인한다", async () => {
    getStatus.mockResolvedValue(AuthorizationRequestStatus.unnecessary)
    const { request } = await renderPermissions()

    await request("HEALTHKIT")

    // 훅은 쓰기 목록을 toWrite 로, 원시 API 는 toShare 로 받는다
    const hook = (useHealthkitAuthorization as jest.Mock).mock.calls[0][0]
    const asked = getStatus.mock.calls[0][0]
    expect(asked.toRead).toEqual(hook.toRead)
    expect(asked.toShare).toEqual(hook.toWrite)
    expect(asked.toShare).toContain("HKWorkoutRouteTypeIdentifier")
    expect(asked).not.toHaveProperty("toWrite")
  })

  it("이미 답했으면 다시 묻지 않는다", async () => {
    getStatus.mockResolvedValue(AuthorizationRequestStatus.unnecessary)
    const { request } = await renderPermissions()

    const res = await request("HEALTHKIT")

    expect(mockHookRequest).not.toHaveBeenCalled()
    expect(res).toMatchObject({ ok: true, requested: false })
  })

  it("HealthKit을 못 쓰는 기기나 iOS가 아니면 묻지 않는다", async () => {
    const { request } = await renderPermissions()

    available.mockReturnValue(false)
    await request("HEALTHKIT")

    available.mockReturnValue(true)
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true })
    await request("HEALTHKIT")

    expect(getStatus).not.toHaveBeenCalled()
    expect(mockHookRequest).not.toHaveBeenCalled()
  })
})

describe("useAppPermissions — LOCATION", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useLocationPermissionStore.setState({ foregroundGranted: false })
  })

  it("허용하면 위치 권한 상태를 바로 알린다", async () => {
    mockGetFg.mockResolvedValue({ status: "undetermined" })
    mockRequestFg.mockResolvedValue({ status: "granted" })
    const { request } = await renderPermissions()

    const res = await request("LOCATION")

    expect(res.ok).toBe(true)
    expect(useLocationPermissionStore.getState().foregroundGranted).toBe(true)
  })

  it("거절하면 권한 없음으로 둔다", async () => {
    useLocationPermissionStore.setState({ foregroundGranted: true })
    mockGetFg.mockResolvedValue({ status: "undetermined" })
    mockRequestFg.mockResolvedValue({ status: "denied" })
    const { request } = await renderPermissions()

    const res = await request("LOCATION")

    expect(res.ok).toBe(false)
    expect(useLocationPermissionStore.getState().foregroundGranted).toBe(false)
  })
})
