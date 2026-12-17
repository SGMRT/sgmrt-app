import { fetchCurrentTemperature, WeatherRequestError } from "@/src/apis/weather";
import { useForegroundLocationGranted } from "@/src/features/permission/useForegroundLocationGranted";
import {
    useLocationInfoStore,
    waitForLocationInfoHydration,
} from "@/src/store/locationInfo";
import { devLog } from "@/src/utils/devLog";
import * as Location from "expo-location";
import { useEffect, useRef } from "react";
import {
    GEOCODE_BACKOFF_MS,
    needAddressUpdate,
    needWeatherUpdate,
} from "./weatherInfoPolicy";

/**
 * 현재 위치를 지켜보며 주소(3km 이동마다)와 날씨(1시간 캐시)를 갱신한다.
 *
 * 날씨 캐시·재시도 시각은 스토어에 저장돼 앱을 다시 켜도 유지되고,
 * 저장된 값을 불러온 뒤에만 판단한다. 같은 시각에 여러 화면이 부르면
 * 요청 하나를 공유한다(fetchCurrentTemperature).
 *
 * 위치 권한은 홈 지도가 열릴 때 묻기 때문에, 처음 설치했을 때는 이 훅이
 * 권한보다 먼저 마운트된다. 허용된 뒤에 위치를 지켜보기 시작한다.
 */
export function useLocationInfoUpdater() {
    const isLoadingRef = useRef(false);
    // 지오코딩 실패 후 재시도 억제 마감 시각 (rate-limit 재호출 증폭 방지)
    const geocodeBackoffUntilRef = useRef(0);
    const locationGranted = useForegroundLocationGranted();

    useEffect(() => {
        if (!locationGranted) return;

        let subscription: Location.LocationSubscription | undefined;
        let cancelled = false;

        const handleLocationUpdate = async (
            location: Location.LocationObject
        ) => {
            if (isLoadingRef.current) return;
            isLoadingRef.current = true;

            try {
                await waitForLocationInfoHydration();
                if (cancelled) return;

                const now = Date.now();
                const {
                    coords,
                    weatherLastUpdated,
                    weatherCoords,
                    weatherRetryAt,
                    updateAddress,
                    updateTemperature,
                    markWeatherFailure,
                } = useLocationInfoStore.getState();

                const current = {
                    lat: location.coords.latitude,
                    lng: location.coords.longitude,
                };

                const shouldUpdateWeather = needWeatherUpdate({
                    now,
                    lastUpdated: weatherLastUpdated
                        ? new Date(weatherLastUpdated).getTime()
                        : null,
                    lastCoord: weatherCoords,
                    current,
                    retryAt: weatherRetryAt,
                });
                const shouldUpdateAddress = needAddressUpdate({
                    now,
                    current,
                    stored: coords,
                    backoffUntil: geocodeBackoffUntilRef.current,
                });

                if (shouldUpdateAddress) {
                    devLog("주소 정보 요청");
                    try {
                        const addressResult = await Location.reverseGeocodeAsync({
                            latitude: current.lat,
                            longitude: current.lng,
                        });
                        const addr = addressResult?.[0];
                        if (addr) {
                            const place =
                                addr.district ??
                                addr.city ??
                                addr.region ??
                                addr.country ??
                                "--";
                            updateAddress(current, place);
                            geocodeBackoffUntilRef.current = 0;
                        }
                    } catch (e) {
                        // rate-limit 등 실패 시 backoff — 매 위치 업데이트마다
                        // 지오코딩을 재호출하는 증폭을 차단 (마지막 주소는 persist로 유지)
                        geocodeBackoffUntilRef.current = now + GEOCODE_BACKOFF_MS;
                        devLog("주소 요청 실패", e);
                    }
                }

                if (shouldUpdateWeather) {
                    devLog("날씨 정보 요청");
                    try {
                        const temperature = await fetchCurrentTemperature(current);
                        updateTemperature(temperature, current);
                    } catch (e) {
                        const status =
                            e instanceof WeatherRequestError ? e.status : null;
                        markWeatherFailure(Date.now(), status);
                        devLog("날씨 요청 실패", { status });
                    }
                }
            } finally {
                isLoadingRef.current = false;
            }
        };

        (async () => {
            try {
                const sub = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.Balanced,
                        timeInterval: 1000 * 60 * 10, // 10분
                        distanceInterval: 1000, // 1km
                    },
                    handleLocationUpdate
                );
                if (cancelled) sub.remove();
                else subscription = sub;
            } catch (error) {
                devLog("위치 정보 조회 실패", error);
            }
        })();

        return () => {
            cancelled = true;
            subscription?.remove();
        };
    }, [locationGranted]);
}
