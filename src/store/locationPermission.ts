import { create } from "zustand";

interface LocationPermissionState {
    /** 앞(포그라운드) 위치 권한이 있는지. 아직 확인하지 않았으면 false */
    foregroundGranted: boolean;
    setForegroundGranted: (granted: boolean) => void;
}

/**
 * 위치 권한 상태.
 *
 * 권한은 앱을 켤 때가 아니라 홈 지도가 열릴 때 묻는다. 그 전에 이미 떠 있는
 * 화면(지도 중심, 날씨)이 허용된 뒤에 위치를 쓰기 시작할 수 있도록,
 * 권한을 묻거나 확인한 결과를 여기에 둔다.
 */
export const useLocationPermissionStore = create<LocationPermissionState>(
    (set) => ({
        foregroundGranted: false,
        setForegroundGranted: (granted) => set({ foregroundGranted: granted }),
    })
);
