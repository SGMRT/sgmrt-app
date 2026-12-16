import { useAuthStore } from "@/src/store/authState";
import { devLog } from "@/src/utils/devLog";
import { useEffect } from "react";
import { View } from "react-native";
import { syncPushDevice } from "./syncPushDevice";
import { usePushNotifications } from "./usePushNotifications";

export default function PushNotificationGate() {
    // 알림을 눌렀을 때의 이동 처리를 건다. 토큰은 아래에서 따로 받는다.
    usePushNotifications();
    const { isLoggedIn } = useAuthStore();

    // 로그인할 때마다 권한을 다시 보고 등록한다. 앱을 켤 때 받은 토큰을 쓰면,
    // 그 뒤에(첫 러닝 뒤나 프로필에서) 알림을 허용한 경우 다시 로그인해도 등록되지 않는다.
    useEffect(() => {
        if (!isLoggedIn) return;
        syncPushDevice()
            .then(() => devLog("registerDevice"))
            // 알림을 허용하지 않았거나 시뮬레이터면 거절된다. 정상이다.
            .catch((error) => devLog("registerDevice skipped", error));
    }, [isLoggedIn]);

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
