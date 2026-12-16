import { registerForPushNotificationsAsync } from "./notifications";
import { registerPushDevice } from "./registerPushDevice";

/**
 * 알림이 허용돼 있으면 이 기기의 푸시 토큰을 받아 서버에 등록한다.
 * 권한은 묻지 않는다. 허용되지 않았거나 시뮬레이터면 거절된다.
 *
 * 알림 권한을 앱을 켤 때가 아니라 나중에(첫 러닝 뒤, 프로필 토글) 받으므로,
 * 허용된 그 자리와 로그인할 때 이 함수로 등록 상태를 맞춘다.
 */
export async function syncPushDevice(): Promise<void> {
    const token = await registerForPushNotificationsAsync();
    if (token) await registerPushDevice(token);
}
