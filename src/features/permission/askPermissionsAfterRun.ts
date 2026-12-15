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

async function askTrackingIfUndetermined(): Promise<void> {
    if (Platform.OS !== "ios") return;

    const before = await getTrackingPermissionsAsync();
    if (before.status !== PermissionStatus.UNDETERMINED) return;

    const after = await requestTrackingPermissionsAsync();
    Settings.setAdvertiserTrackingEnabled(
        after.status === PermissionStatus.GRANTED
    );
}

/**
 * 러닝을 막 마쳤으면(markRunFinished), 아직 답하지 않은 알림·광고 추적(ATT)
 * 권한을 하나씩 묻는다.
 *
 * 앱을 켤 때는 아무것도 묻지 않는다. 위치는 홈 지도에서, 건강은 러닝을
 * 시작할 때 묻고, 나머지 둘은 첫 러닝을 마친 뒤에 묻는다. 이미 답한 권한은
 * 시스템이 다시 묻지 않으므로 두 번째 러닝부터는 아무 일도 없다.
 */
export async function askPermissionsAfterRun(): Promise<void> {
    if (!takeRunFinished()) return;

    try {
        await askNotificationsIfUndetermined();
    } catch (e) {
        errorLog("Notification permission error:", e);
    }

    try {
        await askTrackingIfUndetermined();
    } catch (e) {
        errorLog("Tracking permission error:", e);
    }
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
