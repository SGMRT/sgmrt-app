import { Coordinate, getDistance } from "@/src/utils/mapUtils";

/** 날씨 캐시 유효 시간 (1시간) */
export const WEATHER_CACHE_MS = 60 * 60 * 1000;
/** 이만큼 옮기면 캐시가 살아 있어도 날씨를 다시 받는다 (10km) */
export const WEATHER_RELOCATE_M = 10_000;
/** 위치를 옮겨 다시 받을 때도 이보다 자주는 부르지 않는다 (10분) */
export const WEATHER_MIN_INTERVAL_MS = 10 * 60 * 1000;
/** 날씨 요청 실패 뒤 첫 재시도 간격 (10분). 실패할 때마다 두 배 */
export const WEATHER_RETRY_BASE_MS = 10 * 60 * 1000;
/** 키 무효(401)·한도 초과(429)일 때 첫 재시도 간격 (1시간) */
export const WEATHER_RETRY_BLOCKED_MS = 60 * 60 * 1000;
/** 재시도 간격 상한 (6시간) */
export const WEATHER_RETRY_MAX_MS = 6 * 60 * 60 * 1000;

/** 받은 지 이만큼 지난 기온은 화면에 보이지 않는다 (3시간) — 재시도가 계속 실패할 때 */
export const WEATHER_DISPLAY_MAX_AGE_MS = 3 * 60 * 60 * 1000;

/** 주소 갱신 트리거 이동 거리 (3km) */
export const ADDRESS_DISTANCE_M = 3000;
/** 지오코딩 실패 후 재시도 억제 시간 (10분) */
export const GEOCODE_BACKOFF_MS = 10 * 60 * 1000;

/**
 * 날씨를 다시 받아야 하는지 판정.
 *
 * - 실패 뒤 재시도 시각(retryAt) 전에는 부르지 않는다. 키가 막혔을 때
 *   기기마다 위치가 바뀔 때마다 다시 부르면 차단이 길어진다.
 * - 마지막으로 받은 지 1시간이 지났으면 받는다.
 * - 1시간 전이라도 받은 곳에서 10km 넘게 옮겼고 10분이 지났으면 받는다.
 */
export function needWeatherUpdate(params: {
    now: number;
    lastUpdated: number | null;
    lastCoord: Coordinate | null;
    current: Coordinate;
    retryAt: number | null;
}): boolean {
    const { now, lastUpdated, lastCoord, current, retryAt } = params;
    if (retryAt != null && now < retryAt) return false;
    if (lastUpdated == null) return true;

    const age = now - lastUpdated;
    if (age >= WEATHER_CACHE_MS) return true;
    if (lastCoord == null) return false;
    return (
        age >= WEATHER_MIN_INTERVAL_MS &&
        getDistance(lastCoord, current) >= WEATHER_RELOCATE_M
    );
}

/** 화면에 보여 줄 기온. 없거나 너무 오래됐으면 null */
export function displayTemperature(
    temperature: number | null,
    lastUpdated: number | null,
    now: number
): number | null {
    if (temperature == null || lastUpdated == null) return null;
    return now - lastUpdated < WEATHER_DISPLAY_MAX_AGE_MS ? temperature : null;
}

/**
 * 연속 실패 횟수(이번 실패 포함)와 HTTP 상태로 다음 재시도까지의 간격을 정한다.
 * 401·429는 키 문제라 바로 다시 불러도 소용없으므로 더 길게 쉰다.
 */
export function weatherRetryDelayMs(
    consecutiveFailures: number,
    status: number | null
): number {
    const base =
        status === 401 || status === 429
            ? WEATHER_RETRY_BLOCKED_MS
            : WEATHER_RETRY_BASE_MS;
    const exponent = Math.max(0, consecutiveFailures - 1);
    return Math.min(WEATHER_RETRY_MAX_MS, base * 2 ** exponent);
}

/**
 * 주소(역지오코딩) 갱신이 필요한지 판정.
 *
 * 지오코딩 실패 직후에는 backoff가 끝날 때까지 재시도하지 않는다.
 * 실패 시 저장 좌표가 갱신되지 않아 거리 조건이 계속 참이 되므로,
 * backoff가 없으면 매 위치 업데이트마다 rate-limit된 지오코딩을
 * 반복 호출하게 된다 (REACT-NATIVE-8: 27명에 8,005건).
 */
export function needAddressUpdate(params: {
    now: number;
    current: Coordinate;
    stored: Coordinate | null;
    backoffUntil: number;
}): boolean {
    const { now, current, stored, backoffUntil } = params;
    if (now < backoffUntil) return false;
    const distance = stored ? getDistance(stored, current) : Infinity;
    return distance >= ADDRESS_DISTANCE_M;
}
