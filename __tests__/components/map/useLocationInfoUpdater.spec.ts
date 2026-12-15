import { act, renderHook, waitFor } from "@testing-library/react-native"

const mockWatch = jest.fn()
const mockReverseGeocode = jest.fn()
const mockGetFg = jest.fn()
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: (...args: unknown[]) => mockGetFg(...args),
  watchPositionAsync: (...args: unknown[]) => mockWatch(...args),
  reverseGeocodeAsync: (...args: unknown[]) => mockReverseGeocode(...args),
}))

const mockFetch = jest.fn()
jest.mock("@/src/apis/weather", () => {
  const actual = jest.requireActual("@/src/apis/weather")
  return { ...actual, fetchCurrentTemperature: (...a: unknown[]) => mockFetch(...a) }
})

jest.mock("@/src/utils/devLog", () => ({ devLog: jest.fn() }))

import { WeatherRequestError } from "@/src/apis/weather"
import { useLocationInfoUpdater } from "@/src/components/map/useLocationInfoUpdater"
import { useLocationInfoStore } from "@/src/store/locationInfo"
import { useLocationPermissionStore } from "@/src/store/locationPermission"

const seoulFix = { coords: { latitude: 37.5, longitude: 127.0 } }

/** watchPositionAsync에 넘긴 콜백으로 위치 하나를 흘려보낸다 */
async function emitLocation() {
  await waitFor(() => expect(mockWatch).toHaveBeenCalled())
  const callback = mockWatch.mock.calls[0][1]
  await callback(seoulFix)
}

describe("useLocationInfoUpdater", () => {
  beforeEach(async () => {
    mockWatch.mockReset().mockResolvedValue({ remove: jest.fn() })
    mockReverseGeocode.mockReset().mockResolvedValue([{ district: "강남구" }])
    mockFetch.mockReset()
    mockGetFg.mockReset().mockResolvedValue({ status: "granted" })
    useLocationPermissionStore.setState({ foregroundGranted: false })
    useLocationInfoStore.setState({
      coords: null,
      address: null,
      temperature: null,
      weatherLastUpdated: null,
      weatherCoords: null,
      weatherFailures: 0,
      weatherRetryAt: null,
    })
  })

  it("위치 권한이 없으면 지켜보지 않다가, 허용되면 지켜보기 시작한다", async () => {
    mockGetFg.mockResolvedValue({ status: "undetermined" })
    await renderHook(() => useLocationInfoUpdater())
    await waitFor(() => expect(mockGetFg).toHaveBeenCalled())
    expect(mockWatch).not.toHaveBeenCalled()

    // 홈 지도가 권한을 물어 허용받은 순간
    await act(async () => {
      useLocationPermissionStore.getState().setForegroundGranted(true)
    })

    await waitFor(() => expect(mockWatch).toHaveBeenCalledTimes(1))
  })

  it("캐시가 없으면 기온과 주소를 받아 저장한다", async () => {
    mockFetch.mockResolvedValue(4)
    await renderHook(() => useLocationInfoUpdater())
    await emitLocation()

    const state = useLocationInfoStore.getState()
    expect(state.temperature).toBe(4)
    expect(state.weatherCoords).toEqual({ lat: 37.5, lng: 127.0 })
    expect(state.address).toBe("강남구")
  })

  it("1시간 안에 받은 기온이 있으면 다시 부르지 않는다", async () => {
    useLocationInfoStore.setState({
      temperature: 2,
      weatherLastUpdated: new Date(),
      weatherCoords: { lat: 37.5, lng: 127.0 },
    })
    await renderHook(() => useLocationInfoUpdater())
    await emitLocation()

    expect(mockFetch).not.toHaveBeenCalled()
  })

  it("요청이 429로 실패하면 재시도 시각을 미루고, 그 전에는 다시 부르지 않는다", async () => {
    mockFetch.mockRejectedValue(new WeatherRequestError("blocked", 429))
    await renderHook(() => useLocationInfoUpdater())
    await emitLocation()

    const { weatherFailures, weatherRetryAt } = useLocationInfoStore.getState()
    expect(weatherFailures).toBe(1)
    expect(weatherRetryAt).toBeGreaterThan(Date.now())

    const callback = mockWatch.mock.calls[0][1]
    await callback(seoulFix)
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })
})
