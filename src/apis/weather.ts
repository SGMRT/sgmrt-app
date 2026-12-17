import axios from "axios";
import { Coordinate } from "../utils/mapUtils";

/** 날씨 요청 타임아웃 — 응답이 없으면 로딩 상태에 갇히지 않도록 끊는다 */
const WEATHER_TIMEOUT_MS = 10_000;

export class WeatherRequestError extends Error {
    constructor(
        message: string,
        /** HTTP 상태 코드. 네트워크 오류·타임아웃·응답 형식 오류면 null */
        readonly status: number | null
    ) {
        super(message);
        this.name = "WeatherRequestError";
    }
}

let inFlight: Promise<number> | null = null;

/**
 * 현재 기온(°C)을 받아온다.
 *
 * 홈·솔로·고스트 러닝 화면에 날씨가 동시에 떠 있어도 요청은 한 번만 나가도록
 * 진행 중인 요청을 공유한다. 실패하면 HTTP 상태를 담은 WeatherRequestError를 던진다.
 */
export function fetchCurrentTemperature(coord: Coordinate): Promise<number> {
    if (inFlight) return inFlight;

    inFlight = axios
        .get(
            `https://api.openweathermap.org/data/2.5/weather?lat=${coord.lat}&lon=${coord.lng}&units=metric&appid=${process.env.EXPO_PUBLIC_OWM_TOKEN}`,
            { timeout: WEATHER_TIMEOUT_MS }
        )
        .then((response) => {
            const temperature: unknown = response.data?.main?.temp;
            if (typeof temperature !== "number" || !Number.isFinite(temperature)) {
                throw new WeatherRequestError("날씨 응답에 기온이 없음", null);
            }
            return temperature;
        })
        .catch((error: unknown) => {
            if (error instanceof WeatherRequestError) throw error;
            const status = axios.isAxiosError(error)
                ? (error.response?.status ?? null)
                : null;
            throw new WeatherRequestError("날씨 요청 실패", status);
        })
        .finally(() => {
            inFlight = null;
        });

    return inFlight;
}
