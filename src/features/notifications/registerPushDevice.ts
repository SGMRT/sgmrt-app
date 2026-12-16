import { registerDevice } from "@/src/apis";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import * as Device from "expo-device";
import { Platform } from "react-native";

const DEVICE_UUID_KEY = "@device_uuid";

async function getDeviceUuid(): Promise<string> {
    if (Platform.OS === "ios") {
        const iosId = await Application.getIosIdForVendorAsync();
        if (iosId) return iosId;
    } else if (Platform.OS === "android") {
        const androidId = Application.getAndroidId();
        if (androidId) return androidId;
    }

    const stored = await AsyncStorage.getItem(DEVICE_UUID_KEY);
    if (stored) return stored;

    const generated = `${Device.modelName ?? "unknown"}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await AsyncStorage.setItem(DEVICE_UUID_KEY, generated);
    return generated;
}

/**
 * 이 기기의 푸시 토큰을 서버에 등록한다.
 *
 * 앱을 켤 때(이미 허용한 경우)와 러닝을 마친 뒤 알림을 허용했을 때 부른다.
 */
export async function registerPushDevice(pushToken: string): Promise<void> {
    const deviceUuid = await getDeviceUuid();
    await registerDevice({
        deviceUuid,
        appVersion: Application.nativeApplicationVersion ?? "unknown",
        pushToken,
        osName: Platform.OS,
        osVersion: Platform.Version.toString(),
        modelName: Device.modelName ?? undefined,
    });
}
