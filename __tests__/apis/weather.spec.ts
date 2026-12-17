import axios from "axios"

jest.mock("axios", () => {
  const actual = jest.requireActual("axios")
  return { ...actual, get: jest.fn(), isAxiosError: actual.isAxiosError }
})

import { fetchCurrentTemperature, WeatherRequestError } from "@/src/apis/weather"

const mockedGet = axios.get as jest.Mock
const seoul = { lat: 37.5, lng: 127.0 }

function axiosError(status: number) {
  return Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status },
  })
}

describe("fetchCurrentTemperature", () => {
  beforeEach(() => mockedGet.mockReset())

  it("기온을 돌려준다", async () => {
    mockedGet.mockResolvedValue({ data: { main: { temp: 3.2 } } })
    await expect(fetchCurrentTemperature(seoul)).resolves.toBe(3.2)
  })

  it("동시에 여러 번 불러도 요청은 한 번만 나간다", async () => {
    let resolve!: (v: unknown) => void
    mockedGet.mockReturnValue(new Promise((r) => (resolve = r)))

    const a = fetchCurrentTemperature(seoul)
    const b = fetchCurrentTemperature(seoul)
    resolve({ data: { main: { temp: 1 } } })

    await expect(Promise.all([a, b])).resolves.toEqual([1, 1])
    expect(mockedGet).toHaveBeenCalledTimes(1)
  })

  it("끝난 뒤에는 다시 요청할 수 있다", async () => {
    mockedGet.mockResolvedValue({ data: { main: { temp: 1 } } })
    await fetchCurrentTemperature(seoul)
    await fetchCurrentTemperature(seoul)
    expect(mockedGet).toHaveBeenCalledTimes(2)
  })

  it("타임아웃을 건다", async () => {
    mockedGet.mockResolvedValue({ data: { main: { temp: 1 } } })
    await fetchCurrentTemperature(seoul)
    expect(mockedGet.mock.calls[0][1]).toEqual(
      expect.objectContaining({ timeout: expect.any(Number) })
    )
  })

  it("HTTP 오류는 상태 코드를 담아 던진다", async () => {
    mockedGet.mockRejectedValue(axiosError(429))
    const error = await fetchCurrentTemperature(seoul).catch((e) => e)
    expect(error).toBeInstanceOf(WeatherRequestError)
    expect(error.status).toBe(429)
  })

  it("응답에 기온이 없으면 상태 코드 없이 던진다", async () => {
    mockedGet.mockResolvedValue({ data: { cod: "429" } })
    const error = await fetchCurrentTemperature(seoul).catch((e) => e)
    expect(error).toBeInstanceOf(WeatherRequestError)
    expect(error.status).toBeNull()
  })
})
