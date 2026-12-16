import { renderHook } from "@testing-library/react-native"

const mockRequestOptional = jest.fn()
const mockRequestOrAlert = jest.fn()
jest.mock("@/src/features/permission/useAppPermissions", () => ({
  useAppPermissions: () => ({
    requestOptional: mockRequestOptional,
    requestOrAlert: mockRequestOrAlert,
  }),
}))

const mockPush = jest.fn()
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}))

import { useRunPermissionCheck, useStartRun } from "@/src/features/run/hooks/useStartRun"

describe("useRunPermissionCheck", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequestOptional.mockResolvedValue({ ok: true })
    mockRequestOrAlert.mockResolvedValue(true)
  })

  it("건강 권한을 먼저 묻고, 센서 권한까지 있으면 달릴 수 있다", async () => {
    const { result } = await renderHook(() => useRunPermissionCheck())

    await expect(result.current()).resolves.toBe(true)

    expect(mockRequestOptional).toHaveBeenCalledWith("HEALTHKIT")
    expect(mockRequestOrAlert).toHaveBeenCalledWith("SENSORS", expect.any(String))
    expect(mockRequestOptional.mock.invocationCallOrder[0]).toBeLessThan(
      mockRequestOrAlert.mock.invocationCallOrder[0]
    )
  })

  it("건강 권한을 거절해도 달릴 수 있다", async () => {
    mockRequestOptional.mockResolvedValue({ ok: false })
    const { result } = await renderHook(() => useRunPermissionCheck())

    await expect(result.current()).resolves.toBe(true)
  })

  it("센서 권한이 없으면 달릴 수 없다", async () => {
    mockRequestOrAlert.mockResolvedValue(false)
    const { result } = await renderHook(() => useRunPermissionCheck())

    await expect(result.current()).resolves.toBe(false)
  })
})

describe("useStartRun", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequestOptional.mockResolvedValue({ ok: true })
  })

  it("권한을 확인한 뒤 러닝 화면으로 간다", async () => {
    mockRequestOrAlert.mockResolvedValue(true)
    const { result } = await renderHook(() => useStartRun())

    await result.current()

    expect(mockPush).toHaveBeenCalledWith("/run/solo")
  })

  it("센서 권한이 없으면 러닝 화면으로 가지 않는다", async () => {
    mockRequestOrAlert.mockResolvedValue(false)
    const { result } = await renderHook(() => useStartRun())

    await result.current()

    expect(mockPush).not.toHaveBeenCalled()
  })
})
