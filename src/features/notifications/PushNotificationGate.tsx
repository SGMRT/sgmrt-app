import { useAuthStore } from "@/src/store/authState";
import { devLog, errorLog } from "@/src/utils/devLog";
import { useEffect } from "react";
import { View } from "react-native";
import { registerPushDevice } from "./registerPushDevice";
import { usePushNotifications } from "./usePushNotifications";

export default function PushNotificationGate() {
    const { expoPushToken } = usePushNotifications();
    const { isLoggedIn } = useAuthStore();

    useEffect(() => {
        if (isLoggedIn && expoPushToken && expoPushToken !== "") {
            registerPushDevice(expoPushToken)
                .then(() => {
                    devLog("registerDevice");
                })
                .catch((error) => {
                    errorLog(error);
                });
        }
    }, [expoPushToken, isLoggedIn]);

    return (
        <View style={{ backgroundColor: "white", display: "none" }}>
            {/* 디버깅용 컴포넌트 */}
            {/* <View style={{ padding: 12 }}>
                <Text>Expo Push Token: {expoPushToken}</Text>
                <Text>Title: {notification?.request.content.title ?? ""}</Text>
                <Text>Body: {notification?.request.content.body ?? ""}</Text>
                <Text>
                    Data:{" "}
                    {JSON.stringify(notification?.request.content.data ?? {})}
                </Text>
                <Button
                    title="Test Push"
                    onPress={() => sendPushNotification(expoPushToken)}
                />
            </View> */}
        </View>
    );
}
