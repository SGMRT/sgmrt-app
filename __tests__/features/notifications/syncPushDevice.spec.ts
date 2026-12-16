const mockGetToken = jest.fn()
jest.mock("@/src/features/notifications/notifications", () => ({
  registerForPushNotificationsAsync: (...a: unknown[]) => mockGetToken(...a),
}))

const mockRegisterDevice = jest.fn()
jest.mock("@/src/features/notifications/registerPushDevice", () => ({
  registerPushDevice: (...a: unknown[]) => mockRegisterDevice(...a),
}))

import { syncPushDevice } from "@/src/features/notifications/syncPushDevice"

describe("syncPushDevice", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRegisterDevice.mockResolvedValue(undefined)
  })

  it("알림이 허용돼 있으면 토큰을 받아 기기를 등록한다", async () => {
    mockGetToken.mockResolvedValue("ExponentPushToken[abc]")

    await syncPushDevice()

    expect(mockRegisterDevice).toHaveBeenCalledWith("ExponentPushToken[abc]")
  })

  it("알림이 허용되지 않았으면 등록하지 않고 거절한다", async () => {
    mockGetToken.mockRejectedValue(new Error("not granted"))

    await expect(syncPushDevice()).rejects.toThrow("not granted")
    expect(mockRegisterDevice).not.toHaveBeenCalled()
  })

  it("토큰이 비면 등록하지 않는다", async () => {
    mockGetToken.mockResolvedValue(undefined)

    await syncPushDevice()

    expect(mockRegisterDevice).not.toHaveBeenCalled()
  })
})
