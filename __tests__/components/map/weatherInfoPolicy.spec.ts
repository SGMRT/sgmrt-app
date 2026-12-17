import {
  ADDRESS_DISTANCE_M,
  displayTemperature,
  GEOCODE_BACKOFF_MS,
  needAddressUpdate,
  needWeatherUpdate,
  WEATHER_CACHE_MS,
  WEATHER_DISPLAY_MAX_AGE_MS,
  WEATHER_MIN_INTERVAL_MS,
  WEATHER_RETRY_BASE_MS,
  WEATHER_RETRY_BLOCKED_MS,
  WEATHER_RETRY_MAX_MS,
  weatherRetryDelayMs,
} from "@/src/components/map/weatherInfoPolicy"

const T0 = 1_700_000_000_000
const seoul = { lat: 37.5, lng: 127.0 }
// 약 3.5km 북쪽 (>3km)
const far = { lat: 37.5 + 3500 / 111320, lng: 127.0 }
// 약 1km 북쪽 (<3km)
const near = { lat: 37.5 + 1000 / 111320, lng: 127.0 }

// 약 12km 북쪽 (>10km)
const veryFar = { lat: 37.5 + 12000 / 111320, lng: 127.0 }

describe("needWeatherUpdate", () => {
  const base = {
    now: T0,
    lastUpdated: T0,
    lastCoord: seoul,
    current: seoul,
    retryAt: null,
  }

  it("받은 적이 없으면 갱신한다", () => {
    expect(needWeatherUpdate({ ...base, lastUpdated: null, lastCoord: null })).toBe(true)
  })

  it("1시간이 지나지 않았고 같은 곳이면 갱신하지 않는다", () => {
    expect(needWeatherUpdate({ ...base, now: T0 + WEATHER_CACHE_MS - 1 })).toBe(false)
  })

  it("1시간이 지났으면 갱신한다", () => {
    expect(needWeatherUpdate({ ...base, now: T0 + WEATHER_CACHE_MS })).toBe(true)
  })

  it("10km 넘게 옮겼고 10분이 지났으면 1시간 전이라도 갱신한다", () => {
    expect(
      needWeatherUpdate({ ...base, now: T0 + WEATHER_MIN_INTERVAL_MS, current: veryFar })
    ).toBe(true)
  })

  it("10km 넘게 옮겼어도 10분이 안 지났으면 갱신하지 않는다", () => {
    expect(
      needWeatherUpdate({ ...base, now: T0 + WEATHER_MIN_INTERVAL_MS - 1, current: veryFar })
    ).toBe(false)
  })

  it("3km 정도 옮긴 것은 1시간 캐시를 깨지 않는다", () => {
    expect(
      needWeatherUpdate({ ...base, now: T0 + WEATHER_MIN_INTERVAL_MS, current: far })
    ).toBe(false)
  })

  it("재시도 시각 전에는 1시간이 지났어도 부르지 않는다 (키 차단 중 재호출 방지)", () => {
    expect(
      needWeatherUpdate({
        ...base,
        now: T0 + WEATHER_CACHE_MS,
        retryAt: T0 + WEATHER_CACHE_MS + 1,
      })
    ).toBe(false)
  })

  it("재시도 시각이 지나면 다시 부른다", () => {
    expect(
      needWeatherUpdate({
        ...base,
        now: T0 + WEATHER_CACHE_MS,
        retryAt: T0 + WEATHER_CACHE_MS,
      })
    ).toBe(true)
  })
})

describe("weatherRetryDelayMs", () => {
  it("일반 실패는 10분부터 두 배씩 늘린다", () => {
    expect(weatherRetryDelayMs(1, null)).toBe(WEATHER_RETRY_BASE_MS)
    expect(weatherRetryDelayMs(2, 500)).toBe(WEATHER_RETRY_BASE_MS * 2)
    expect(weatherRetryDelayMs(3, null)).toBe(WEATHER_RETRY_BASE_MS * 4)
  })

  it("401·429(키 무효·한도 초과)는 1시간부터 쉰다", () => {
    expect(weatherRetryDelayMs(1, 429)).toBe(WEATHER_RETRY_BLOCKED_MS)
    expect(weatherRetryDelayMs(1, 401)).toBe(WEATHER_RETRY_BLOCKED_MS)
    expect(weatherRetryDelayMs(2, 429)).toBe(WEATHER_RETRY_BLOCKED_MS * 2)
  })

  it("6시간을 넘지 않는다", () => {
    expect(weatherRetryDelayMs(20, 429)).toBe(WEATHER_RETRY_MAX_MS)
    expect(weatherRetryDelayMs(20, null)).toBe(WEATHER_RETRY_MAX_MS)
  })
})

describe("displayTemperature", () => {
  it("0도도 그대로 보여 준다", () => {
    expect(displayTemperature(0, T0, T0)).toBe(0)
  })

  it("기온이나 받은 시각이 없으면 null", () => {
    expect(displayTemperature(null, T0, T0)).toBeNull()
    expect(displayTemperature(5, null, T0)).toBeNull()
  })

  it("3시간 넘게 지난 기온은 보이지 않는다", () => {
    expect(displayTemperature(5, T0, T0 + WEATHER_DISPLAY_MAX_AGE_MS - 1)).toBe(5)
    expect(displayTemperature(5, T0, T0 + WEATHER_DISPLAY_MAX_AGE_MS)).toBeNull()
  })
})

describe("needAddressUpdate", () => {
  it("저장된 좌표가 없으면(최초) 갱신한다", () => {
    expect(
      needAddressUpdate({
        now: T0,
        current: seoul,
        stored: null,
        backoffUntil: 0,
      })
    ).toBe(true)
  })

  it("3km 미만 이동이면 갱신하지 않는다", () => {
    expect(
      needAddressUpdate({
        now: T0,
        current: near,
        stored: seoul,
        backoffUntil: 0,
      })
    ).toBe(false)
  })

  it("3km 이상 이동이면 갱신한다", () => {
    expect(
      needAddressUpdate({
        now: T0,
        current: far,
        stored: seoul,
        backoffUntil: 0,
      })
    ).toBe(true)
  })

  it("backoff 중이면 3km 이상 이동해도 갱신하지 않는다 (재호출 증폭 차단)", () => {
    expect(
      needAddressUpdate({
        now: T0,
        current: far,
        stored: seoul,
        backoffUntil: T0 + GEOCODE_BACKOFF_MS,
      })
    ).toBe(false)
  })

  it("backoff가 끝나면 다시 갱신한다", () => {
    expect(
      needAddressUpdate({
        now: T0 + GEOCODE_BACKOFF_MS,
        current: far,
        stored: seoul,
        backoffUntil: T0 + GEOCODE_BACKOFF_MS,
      })
    ).toBe(true)
  })

  it("상수값이 명세와 일치한다", () => {
    expect(ADDRESS_DISTANCE_M).toBe(3000)
    expect(WEATHER_CACHE_MS).toBe(60 * 60 * 1000)
    expect(GEOCODE_BACKOFF_MS).toBe(10 * 60 * 1000)
  })
})
