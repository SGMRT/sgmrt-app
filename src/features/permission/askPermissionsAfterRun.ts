import { gatherAdsConsent, startAdsIfAllowed } from "@/src/features/ads/adsConsent";
import { errorLog } from "@/src/utils/devLog";
import { runAfterInteractions } from "@/src/utils/runAfterInteractions";
import * as Notifications from "expo-notifications";
import {
    getTrackingPermissionsAsync,
    PermissionStatus,
    requestTrackingPermissionsAsync,
} from "expo-tracking-transparency";
import { useEffect } from "react";
import { Platform } from "react-native";
import { Settings } from "react-native-fbsdk-next";
import { registerForPushNotificationsAsync } from "../notifications/notifications";
import { registerPushDevice } from "../notifications/registerPushDevice";
import { takeRunFinished } from "./runFinishedSignal";

/** 결과 화면이 뜨고 권한을 묻기까지 기다리는 시간. 기록을 먼저 보여 준다. */
export const PROMPT_DELAY_MS = 1000;

async function askNotificationsIfUndetermined(): Promise<void> {
    const current = await Notifications.getPermissionsAsync();
    if (current.status !== "undetermined") return;

    const next = await Notifications.requestPermissionsAsync();
    if (next.status !== "granted") return;

    // 토큰 등록은 네트워크를 타므로 기다리지 않는다. 다음 권한 창이 늦게 뜨지 않게.
    registerForPushNotificationsAsync()
        .then((token) => (token ? registerPushDevice(token) : undefined))
        .catch((e) => errorLog("Push registration error:", e));
}

/**
 * AdMob 에 ATT 메시지를 설정해 두면 동의 폼이 ATT 안내와 ATT 창을 띄운다.
 * 폼이 묻지 않았을 때(메시지가 없거나 폼이 실패했을 때)만 직접 묻는다.
 */
async function askTrackingIfUndetermined(): Promise<void> {
    if (Platform.OS !== "ios") return;

    let { status } = await getTrackingPermissionsAsync();
    if (status === PermissionStatus.UNDETERMINED) {
        ({ status } = await requestTrackingPermissionsAsync());
    }
    Settings.setAdvertiserTrackingEnabled(status === PermissionStatus.GRANTED);
}

/**
 * 러닝을 막 마쳤으면(markRunFinished), 아직 답하지 않은 알림, 광고 동의와
 * 광고 추적(ATT)을 차례로 묻는다.
 *
 * 앱을 켤 때는 아무것도 묻지 않는다. 위치는 홈 지도에서, 건강은 러닝을
 * 시작할 때 묻고, 나머지는 첫 러닝을 마친 뒤에 묻는다. 이미 답한 것은
 * 다시 묻지 않으므로 두 번째 러닝부터는 창이 뜨지 않는다.
 */
export async function askPermissionsAfterRun(): Promise<void> {
    if (!takeRunFinished()) return;

    try {
        await askNotificationsIfUndetermined();
    } catch (e) {
        errorLog("Notification permission error:", e);
    }

    try {
        await gatherAdsConsent();
    } catch (e) {
        errorLog("Ads consent form error:", e);
    }

    try {
        await askTrackingIfUndetermined();
    } catch (e) {
        errorLog("Tracking permission error:", e);
    }

    // 앱을 켤 때 동의가 없어 광고를 켜지 못했으면 이제 켠다.
    await startAdsIfAllowed();
}

/** 결과 화면에서 부른다. 화면이 자리 잡은 뒤에 askPermissionsAfterRun 을 돌린다. */
export function useAskPermissionsAfterRun(): void {
    useEffect(() => {
        let task: { cancel: () => void } | undefined;
        const timer = setTimeout(() => {
            task = runAfterInteractions(() => askPermissionsAfterRun());
        }, PROMPT_DELAY_MS);

        return () => {
            clearTimeout(timer);
            task?.cancel();
        };
    }, []);
}
