const mockRequestInfoUpdate = jest.fn()
const mockGatherConsent = jest.fn()
const mockLoadAndShow = jest.fn()
const mockGetConsentInfo = jest.fn()
const mockInitialize = jest.fn()
const mockSetRequestConfiguration = jest.fn()

jest.mock("react-native-google-mobile-ads", () => ({
  __esModule: true,
  default: () => ({
    initialize: (...a: unknown[]) => mockInitialize(...a),
    setRequestConfiguration: (...a: unknown[]) => mockSetRequestConfiguration(...a),
  }),
  AdsConsent: {
    requestInfoUpdate: (...a: unknown[]) => mockRequestInfoUpdate(...a),
    gatherConsent: (...a: unknown[]) => mockGatherConsent(...a),
    loadAndShowConsentFormIfRequired: (...a: unknown[]) => mockLoadAndShow(...a),
    getConsentInfo: (...a: unknown[]) => mockGetConsentInfo(...a),
  },
  AdsConsentDebugGeography: { DISABLED: 0, EEA: 1 },
  MaxAdContentRating: { T: "T" },
}))

jest.mock("@/src/utils/devLog", () => ({ devLog: jest.fn(), errorLog: jest.fn() }))

// 광고 스위치. 기존 테스트는 켜진 상태를, 마지막 묶음은 꺼진 상태를 본다.
const mockAds = { enabled: true }
jest.mock("@/src/features/ads/adsEnabled", () => ({
  get ADS_ENABLED() {
    return mockAds.enabled
  },
}))

type AdsConsentModule = typeof import("@/src/features/ads/adsConsent")

/** 광고를 켰는지 기억하는 모듈 상태를 테스트마다 새로 시작한다 */
function loadModule(): AdsConsentModule {
  let mod: AdsConsentModule | undefined
  jest.isolateModules(() => {
    mod = require("@/src/features/ads/adsConsent")
  })
  return mod as AdsConsentModule
}

describe("adsConsent", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRequestInfoUpdate.mockResolvedValue({})
    mockGatherConsent.mockResolvedValue({ canRequestAds: true })
    mockInitialize.mockResolvedValue([])
    mockSetRequestConfiguration.mockResolvedValue(undefined)
  })

  it("앱을 켤 때는 동의 상태만 받고 폼은 띄우지 않는다", async () => {
    const { refreshAdsConsentInfo } = loadModule()

    await refreshAdsConsentInfo()

    expect(mockRequestInfoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ debugGeography: 0 })
    )
    expect(mockGatherConsent).not.toHaveBeenCalled()
    expect(mockLoadAndShow).not.toHaveBeenCalled()
  })

  it("러닝 뒤에는 동의 폼까지 띄운다", async () => {
    const { gatherAdsConsent } = loadModule()

    await gatherAdsConsent()

    expect(mockGatherConsent).toHaveBeenCalledTimes(1)
  })

  it("동의가 없으면 광고를 켜지 않는다", async () => {
    mockGetConsentInfo.mockResolvedValue({ canRequestAds: false })
    const { startAdsIfAllowed } = loadModule()

    await expect(startAdsIfAllowed()).resolves.toBe(false)
    expect(mockInitialize).not.toHaveBeenCalled()
  })

  it("동의가 있으면 광고를 한 번만 켠다", async () => {
    mockGetConsentInfo.mockResolvedValue({ canRequestAds: true })
    const { startAdsIfAllowed } = loadModule()

    await expect(startAdsIfAllowed()).resolves.toBe(true)
    await expect(startAdsIfAllowed()).resolves.toBe(true)
    expect(mockInitialize).toHaveBeenCalledTimes(1)
  })

  it("나중에 동의를 받으면 그때 켠다", async () => {
    mockGetConsentInfo.mockResolvedValueOnce({ canRequestAds: false })
    mockGetConsentInfo.mockResolvedValueOnce({ canRequestAds: true })
    const { startAdsIfAllowed } = loadModule()

    await startAdsIfAllowed()
    await startAdsIfAllowed()

    expect(mockInitialize).toHaveBeenCalledTimes(1)
  })

  it("광고 SDK 초기화가 실패해도 던지지 않는다", async () => {
    mockGetConsentInfo.mockResolvedValue({ canRequestAds: true })
    mockInitialize.mockRejectedValue(new Error("init failed"))
    const { startAdsIfAllowed } = loadModule()

    await expect(startAdsIfAllowed()).resolves.toBe(false)
  })

  describe("광고를 꺼 두면", () => {
    beforeEach(() => {
      mockAds.enabled = false
      mockGetConsentInfo.mockResolvedValue({ canRequestAds: true })
    })
    afterEach(() => {
      mockAds.enabled = true
    })

    it("동의 상태도 받지 않고 동의 폼도 띄우지 않는다", async () => {
      const { refreshAdsConsentInfo, gatherAdsConsent } = loadModule()

      await refreshAdsConsentInfo()
      await gatherAdsConsent()

      expect(mockRequestInfoUpdate).not.toHaveBeenCalled()
      expect(mockGatherConsent).not.toHaveBeenCalled()
    })

    it("동의가 있어도 광고 SDK 를 켜지 않는다", async () => {
      const { startAdsIfAllowed } = loadModule()

      await expect(startAdsIfAllowed()).resolves.toBe(false)
      expect(mockInitialize).not.toHaveBeenCalled()
      expect(mockSetRequestConfiguration).not.toHaveBeenCalled()
    })
  })
})
