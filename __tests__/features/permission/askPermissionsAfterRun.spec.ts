import { renderHook } from "@testing-library/react-native"
import { Platform } from "react-native"

const mockGetNotif = jest.fn()
const mockRequestNotif = jest.fn()
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: (...a: unknown[]) => mockGetNotif(...a),
  requestPermissionsAsync: (...a: unknown[]) => mockRequestNotif(...a),
}))

const mockGetATT = jest.fn()
const mockRequestATT = jest.fn()
jest.mock("expo-tracking-transparency", () => ({
  PermissionStatus: { UNDETERMINED: "undetermined", GRANTED: "granted", DENIED: "denied" },
  getTrackingPermissionsAsync: (...a: unknown[]) => mockGetATT(...a),
  requestTrackingPermissionsAsync: (...a: unknown[]) => mockRequestATT(...a),
}))

const mockSetTracking = jest.fn()
jest.mock("react-native-fbsdk-next", () => ({
  Settings: { setAdvertiserTrackingEnabled: (...a: unknown[]) => mockSetTracking(...a) },
}))

const mockGetToken = jest.fn()
jest.mock("@/src/features/notifications/notifications", () => ({
  registerForPushNotificationsAsync: (...a: unknown[]) => mockGetToken(...a),
}))

const mockRegisterDevice = jest.fn()
jest.mock("@/src/features/notifications/registerPushDevice", () => ({
  registerPushDevice: (...a: unknown[]) => mockRegisterDevice(...a),
}))

const mockGatherConsent = jest.fn()
const mockStartAds = jest.fn()
jest.mock("@/src/features/ads/adsConsent", () => ({
  gatherAdsConsent: (...a: unknown[]) => mockGatherConsent(...a),
  startAdsIfAllowed: (...a: unknown[]) => mockStartAds(...a),
}))

jest.mock("@/src/utils/devLog", () => ({ devLog: jest.fn(), errorLog: jest.fn() }))

import {
  askPermissionsAfterRun,
  PROMPT_DELAY_MS,
  useAskPermissionsAfterRun,
} from "@/src/features/permission/askPermissionsAfterRun"
import { markRunFinished } from "@/src/features/permission/runFinishedSignal"

/** 방금 저장한 기록과, 목록에서 여는 지난 기록 */
const RUN = 3420
const PAST_RUN = 3000

/** 앞 테스트가 남긴 "방금 러닝을 마쳤다" 표시를 비운다 */
async function drainRunFinished() {
  mockGetNotif.mockResolvedValue({ status: "denied" })
  mockGetATT.mockResolvedValue({ status: "denied" })
  await askPermissionsAfterRun(RUN)
  jest.clearAllMocks()
}

/** 대기 중인 프로미스 콜백을 돌린다 */
async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

describe("askPermissionsAfterRun", () => {
  const originalOS = Platform.OS

  beforeEach(async () => {
    await drainRunFinished()
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true })
    mockGetNotif.mockResolvedValue({ status: "undetermined" })
    mockRequestNotif.mockResolvedValue({ status: "granted" })
    mockGetATT.mockResolvedValue({ status: "undetermined" })
    mockRequestATT.mockResolvedValue({ status: "granted" })
    mockGetToken.mockResolvedValue("ExponentPushToken[test]")
    mockRegisterDevice.mockResolvedValue(undefined)
    mockGatherConsent.mockResolvedValue(undefined)
    mockStartAds.mockResolvedValue(true)
  })

  afterAll(() => {
    Object.defineProperty(Platform, "OS", { value: originalOS, configurable: true })
  })

  it("러닝을 마치지 않았으면 아무것도 묻지 않는다", async () => {

    await askPermissionsAfterRun(RUN)

    expect(mockRequestNotif).not.toHaveBeenCalled()
    expect(mockGatherConsent).not.toHaveBeenCalled()
    expect(mockRequestATT).not.toHaveBeenCalled()
  })

  it("알림, 광고 동의 폼, 광고 켜기 순서로 진행한다", async () => {
    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)

    const notif = mockRequestNotif.mock.invocationCallOrder[0]
    const consent = mockGatherConsent.mock.invocationCallOrder[0]
    const start = mockStartAds.mock.invocationCallOrder[0]
    expect(notif).toBeLessThan(consent)
    expect(consent).toBeLessThan(start)
  })

  it("동의 폼이 광고 추적을 물었으면 다시 묻지 않고 그 답을 Facebook SDK에 알린다", async () => {
    // AdMob 에 ATT 메시지가 있으면 동의 폼이 ATT 창을 띄운다
    mockGatherConsent.mockImplementation(async () => {
      mockGetATT.mockResolvedValue({ status: "granted" })
    })

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)

    expect(mockRequestATT).not.toHaveBeenCalled()
    expect(mockSetTracking).toHaveBeenCalledWith(true)
  })

  it("동의 폼이 실패해도 광고 추적은 직접 묻고 광고를 켠다", async () => {
    mockGatherConsent.mockRejectedValue(new Error("form failed"))

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)

    expect(mockRequestATT).toHaveBeenCalledTimes(1)
    expect(mockStartAds).toHaveBeenCalledTimes(1)
  })

  it("알림을 먼저 묻고, 답한 뒤에 광고 추적을 묻는다", async () => {
    let answerNotif: (v: { status: string }) => void = () => {}
    mockRequestNotif.mockReturnValue(new Promise((r) => (answerNotif = r)))

    markRunFinished(RUN)
    const pending = askPermissionsAfterRun(RUN)
    await flush()
    expect(mockRequestNotif).toHaveBeenCalledTimes(1)
    expect(mockRequestATT).not.toHaveBeenCalled()

    answerNotif({ status: "denied" })
    await pending
    expect(mockRequestATT).toHaveBeenCalledTimes(1)
  })

  it("알림을 허용하면 푸시 토큰을 서버에 등록한다", async () => {

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)
    await flush()

    expect(mockRegisterDevice).toHaveBeenCalledWith("ExponentPushToken[test]")
  })

  it("알림을 거절하면 토큰을 받지 않는다", async () => {
    mockRequestNotif.mockResolvedValue({ status: "denied" })

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)
    await flush()

    expect(mockGetToken).not.toHaveBeenCalled()
    expect(mockRegisterDevice).not.toHaveBeenCalled()
  })

  it("광고 추적 결과를 Facebook SDK에 알린다", async () => {
    mockRequestATT.mockResolvedValue({ status: "denied" })

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)

    expect(mockSetTracking).toHaveBeenCalledWith(false)
  })

  it("이미 답한 권한은 다시 묻지 않는다", async () => {
    mockGetNotif.mockResolvedValue({ status: "denied" })
    mockGetATT.mockResolvedValue({ status: "granted" })

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)

    expect(mockRequestNotif).not.toHaveBeenCalled()
    expect(mockRequestATT).not.toHaveBeenCalled()
  })

  it("러닝 한 번에 한 번만 묻는다", async () => {

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)
    await askPermissionsAfterRun(RUN)

    expect(mockRequestNotif).toHaveBeenCalledTimes(1)
    expect(mockRequestATT).toHaveBeenCalledTimes(1)
  })

  it("알림 권한 확인이 실패해도 광고 추적은 묻는다", async () => {
    mockGetNotif.mockRejectedValue(new Error("boom"))

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)

    expect(mockRequestATT).toHaveBeenCalledTimes(1)
  })

  it("다른 기록의 결과에서는 묻지 않고, 그 기록의 결과에서 묻는다", async () => {
    // 결과 화면을 1초 안에 나가 표시가 남은 채 지난 기록을 연 경우
    markRunFinished(RUN)
    await askPermissionsAfterRun(PAST_RUN)
    expect(mockRequestNotif).not.toHaveBeenCalled()
    expect(mockGatherConsent).not.toHaveBeenCalled()

    await askPermissionsAfterRun(RUN)
    expect(mockRequestNotif).toHaveBeenCalledTimes(1)
  })

  it("알림을 이미 허용했으면 묻지 않고 기기만 등록한다", async () => {
    // 프로필에서 먼저 허용한 경우
    mockGetNotif.mockResolvedValue({ status: "granted" })

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)
    await flush()

    expect(mockRequestNotif).not.toHaveBeenCalled()
    expect(mockRegisterDevice).toHaveBeenCalledWith("ExponentPushToken[test]")
  })

  it("iOS가 아니면 광고 추적을 묻지 않는다", async () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true })

    markRunFinished(RUN)
    await askPermissionsAfterRun(RUN)

    expect(mockRequestNotif).toHaveBeenCalledTimes(1)
    expect(mockGetATT).not.toHaveBeenCalled()
  })
})

describe("useAskPermissionsAfterRun", () => {
  beforeEach(async () => {
    await drainRunFinished()
    jest.useFakeTimers()
    mockGetNotif.mockResolvedValue({ status: "undetermined" })
    mockRequestNotif.mockResolvedValue({ status: "denied" })
    mockGetATT.mockResolvedValue({ status: "granted" })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it("결과 화면이 뜨고 잠시 뒤에 묻는다", async () => {
    markRunFinished(RUN)
    await renderHook(() => useAskPermissionsAfterRun(RUN))

    jest.advanceTimersByTime(PROMPT_DELAY_MS - 1)
    await flush()
    expect(mockGetNotif).not.toHaveBeenCalled()

    jest.advanceTimersByTime(1)
    jest.runOnlyPendingTimers()
    await flush()
    expect(mockRequestNotif).toHaveBeenCalledTimes(1)
  })

  it("그 전에 화면을 떠나면 묻지 않는다", async () => {
    markRunFinished(RUN)
    const { unmount } = await renderHook(() => useAskPermissionsAfterRun(RUN))

    await unmount()
    jest.advanceTimersByTime(PROMPT_DELAY_MS * 2)
    jest.runOnlyPendingTimers()
    await flush()

    expect(mockGetNotif).not.toHaveBeenCalled()
  })
})
