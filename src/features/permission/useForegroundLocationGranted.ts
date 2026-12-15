import { useLocationPermissionStore } from "@/src/store/locationPermission";
import * as Location from "expo-location";
import { useEffect } from "react";
import { AppState } from "react-native";

/**
 * 앞(포그라운드) 위치 권한이 있는지 돌려준다.
 *
 * 마운트할 때 한 번, 앱이 다시 활성화될 때마다(설정 앱에서 바꾸고 돌아온 경우)
 * 확인한다. 권한 요청 결과는 useAppPermissions 가 바로 반영하므로, 허용하는 순간
 * 이 값을 쓰는 화면이 위치를 쓰기 시작한다.
 */
export function useForegroundLocationGranted(): boolean {
    const granted = useLocationPermissionStore((s) => s.foregroundGranted);

    useEffect(() => {
        const refresh = async () => {
            try {
                const { status } = await Location.getForegroundPermissionsAsync();
                useLocationPermissionStore
                    .getState()
                    .setForegroundGranted(status === "granted");
            } catch {
                // 확인에 실패하면 이전 값을 그대로 둔다
            }
        };

        void refresh();
        const sub = AppState.addEventListener("change", (next) => {
            if (next === "active") void refresh();
        });
        return () => sub.remove();
    }, []);

    return granted;
}
