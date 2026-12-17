import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { weatherRetryDelayMs } from "../components/map/weatherInfoPolicy";
import { Coordinate } from "../utils/mapUtils";

interface LocationInfoState {
    coords: Coordinate | null;
    address: string | null;
    temperature: number | null;
    lastUpdated: Date | null; // 주소 업데이트 시간
    weatherLastUpdated: Date | null; // 날씨 업데이트 시간 (별도 관리)
    /** 날씨를 받은 위치 — 많이 옮기면 캐시 시간 전이라도 다시 받는다 */
    weatherCoords: Coordinate | null;
    /** 날씨 요청 연속 실패 횟수 */
    weatherFailures: number;
    /** 이 시각(ms) 전에는 날씨를 다시 부르지 않는다. 앱을 다시 켜도 유지 */
    weatherRetryAt: number | null;
    setLocationInfo: (
        coords: Coordinate,
        address: string,
        temperature: number
    ) => void;
    updateAddress: (coords: Coordinate, address: string) => void;
    updateTemperature: (temperature: number, coords?: Coordinate) => void;
    markWeatherFailure: (now: number, status: number | null) => void;
}

export const useLocationInfoStore = create<LocationInfoState>()(
    persist(
        (set) => ({
            coords: null,
            address: null,
            temperature: null,
            lastUpdated: null,
            weatherLastUpdated: null,
            weatherCoords: null,
            weatherFailures: 0,
            weatherRetryAt: null,
            setLocationInfo: (coords, address, temperature) =>
                set({
                    coords,
                    address,
                    temperature,
                    lastUpdated: new Date(),
                    weatherLastUpdated: new Date(),
                }),
            updateAddress: (coords, address) =>
                set({
                    coords,
                    address,
                    lastUpdated: new Date(),
                }),
            updateTemperature: (temperature, coords) =>
                set((state) => ({
                    temperature,
                    weatherLastUpdated: new Date(),
                    weatherCoords: coords ?? state.weatherCoords,
                    weatherFailures: 0,
                    weatherRetryAt: null,
                })),
            markWeatherFailure: (now, status) =>
                set((state) => {
                    const weatherFailures = state.weatherFailures + 1;
                    return {
                        weatherFailures,
                        weatherRetryAt:
                            now + weatherRetryDelayMs(weatherFailures, status),
                    };
                }),
        }),
        {
            name: "location-info",
            storage: {
                getItem: async (name) => {
                    const raw = await AsyncStorage.getItem(name);
                    return raw ? JSON.parse(raw) : null;
                },
                setItem: async (name, value) => {
                    await AsyncStorage.setItem(name, JSON.stringify(value));
                },
                removeItem: async (name) => {
                    await AsyncStorage.removeItem(name);
                },
            },
        }
    )
);

/**
 * 저장된 날씨·주소를 불러올 때까지 기다린다.
 * 앱을 막 켰을 때 불러오기 전에 "캐시 없음"으로 판단해 날씨를 다시 부르지 않도록 한다.
 */
export function waitForLocationInfoHydration(): Promise<void> {
    const { persist } = useLocationInfoStore;
    if (persist.hasHydrated()) return Promise.resolve();
    return new Promise((resolve) => {
        const unsubscribe = persist.onFinishHydration(() => {
            unsubscribe();
            resolve();
        });
    });
}
