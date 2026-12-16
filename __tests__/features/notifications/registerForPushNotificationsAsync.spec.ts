const mockGetPermissions = jest.fn()
const mockRequestPermissions = jest.fn()
const mockGetToken = jest.fn()
jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { MAX: 5 },
  getPermissionsAsync: (...a: unknown[]) => mockGetPermissions(...a),
  requestPermissionsAsync: (...a: unknown[]) => mockRequestPermissions(...a),
  getExpoPushTokenAsync: (...a: unknown[]) => mockGetToken(...a),
}))

jest.mock("expo-device", () => ({ isDevice: true }))

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: "test-project" } } } },
}))

import { registerForPushNotificationsAsync } from "@/src/features/notifications/notifications"

describe("registerForPushNotificationsAsync", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetToken.mockResolvedValue({ data: "ExponentPushToken[test]" })
  })

  it("알림 권한이 없으면 묻지 않고 실패한다", async () => {
    mockGetPermissions.mockResolvedValue({ status: "undetermined" })

    await expect(registerForPushNotificationsAsync()).rejects.toThrow("not granted")

    expect(mockRequestPermissions).not.toHaveBeenCalled()
    expect(mockGetToken).not.toHaveBeenCalled()
  })

  it("이미 허용했으면 토큰을 돌려준다", async () => {
    mockGetPermissions.mockResolvedValue({ status: "granted" })

    await expect(registerForPushNotificationsAsync()).resolves.toBe("ExponentPushToken[test]")

    expect(mockRequestPermissions).not.toHaveBeenCalled()
    expect(mockGetToken).toHaveBeenCalledWith({ projectId: "test-project" })
  })
})
