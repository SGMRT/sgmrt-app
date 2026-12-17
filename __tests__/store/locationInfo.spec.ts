import {
  WEATHER_RETRY_BASE_MS,
  WEATHER_RETRY_BLOCKED_MS,
} from "@/src/components/map/weatherInfoPolicy"
import {
  useLocationInfoStore,
  waitForLocationInfoHydration,
} from "@/src/store/locationInfo"

const T0 = 1_700_000_000_000
const seoul = { lat: 37.5, lng: 127.0 }

describe("locationInfo 날씨 캐시 상태", () => {
  beforeEach(() => {
    useLocationInfoStore.setState({
      temperature: null,
      weatherLastUpdated: null,
      weatherCoords: null,
      weatherFailures: 0,
      weatherRetryAt: null,
    })
  })

  it("실패할 때마다 실패 횟수를 늘리고 재시도 시각을 미룬다", () => {
    const { markWeatherFailure } = useLocationInfoStore.getState()

    markWeatherFailure(T0, null)
    expect(useLocationInfoStore.getState().weatherFailures).toBe(1)
    expect(useLocationInfoStore.getState().weatherRetryAt).toBe(T0 + WEATHER_RETRY_BASE_MS)

    markWeatherFailure(T0, 429)
    expect(useLocationInfoStore.getState().weatherFailures).toBe(2)
    expect(useLocationInfoStore.getState().weatherRetryAt).toBe(
      T0 + WEATHER_RETRY_BLOCKED_MS * 2
    )
  })

  it("성공하면 기온·위치를 저장하고 실패 상태를 지운다", () => {
    const { markWeatherFailure, updateTemperature } = useLocationInfoStore.getState()
    markWeatherFailure(T0, 429)

    updateTemperature(-1.5, seoul)

    const state = useLocationInfoStore.getState()
    expect(state.temperature).toBe(-1.5)
    expect(state.weatherCoords).toEqual(seoul)
    expect(state.weatherLastUpdated).not.toBeNull()
    expect(state.weatherFailures).toBe(0)
    expect(state.weatherRetryAt).toBeNull()
  })

  it("저장소 불러오기가 끝나면 기다림이 풀린다", async () => {
    await expect(waitForLocationInfoHydration()).resolves.toBeUndefined()
  })
})
