import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

/**
 * 푸시 토큰을 받는다. 알림 권한이 없으면 묻지 않고 실패한다.
 *
 * 앱을 켤 때 권한 창을 띄우지 않으려고, 권한은 첫 러닝을 마친 뒤
 * 결과 화면에서 묻는다(askPermissionsAfterRun).
 */
export async function registerForPushNotificationsAsync(): Promise<
    string | undefined
> {
    if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
            name: "default",
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#FF231F7C",
        });
    }

    if (!Device.isDevice) {
        throw new Error(
            "[Push Notifications] Push notifications are not supported on simulators or emulators."
        );
    }

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
        throw new Error(
            "[Push Notifications] Permission for getting push token is not granted."
        );
    }

    const projectId =
        (Constants?.expoConfig as any)?.extra?.eas?.projectId ??
        (Constants as any)?.easConfig?.projectId;

    if (!projectId) {
        throw new Error("[Push Notifications] Project ID is not found.");
    }

    const token = (await Notifications.getExpoPushTokenAsync({ projectId }))
        .data;
    return token;
}

export async function sendPushNotification(expoPushToken: string) {
    const message = {
        to: expoPushToken,
        sound: "default",
        title: "Example Title",
        body: "Example Body",
        data: { data: "goes here" },
    };

    await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
            Accept: "application/json",
            "Accept-Encoding": "gzip, deflate",
            "Content-Type": "application/json",
        },
        body: JSON.stringify(message),
    });
}
