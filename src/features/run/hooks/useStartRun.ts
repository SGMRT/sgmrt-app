import { useCallback } from "react";
import { useRouter } from "expo-router";
import { useAppPermissions } from "@/src/features/permission/useAppPermissions";

/**
 * 러닝을 시작하기 전에 권한을 확인한다. 달릴 수 있으면 true.
 *
 * 건강 권한은 없어도 달릴 수 있으므로 물어만 보고 넘어간다.
 * 센서 권한은 없으면 기록이 비므로 막는다.
 *
 * 앱을 켤 때는 건강 권한을 묻지 않으므로, 러닝 화면으로 가는 버튼은
 * 모두 이 확인을 먼저 거친다(탭 바 시작 버튼, 고스티와 러닝 시작 등).
 */
export function useRunPermissionCheck() {
    const { requestOptional, requestOrAlert } = useAppPermissions();

    return useCallback(async (): Promise<boolean> => {
        await requestOptional("HEALTHKIT");

        return await requestOrAlert(
            "SENSORS",
            "러닝 중 측정을 위해 권한이 필요해요"
        );
    }, [requestOptional, requestOrAlert]);
}

/**
 * 러닝을 시작한다.
 *
 * 예전에는 지도 화면 안에 있던 동작이다. 시작 버튼이 탭 바 한가운데로 옮겨
 * 모든 화면에 고정으로 서게 되면서, 누름을 받는 쪽도 화면이 아니라
 * 탭 바가 됐다. 탭 바는 공용 컴포넌트라 권한과 이동을 직접 알면 안 되므로
 * 그 몫을 이 훅이 받는다.
 */
export function useStartRun() {
    const checkRunPermissions = useRunPermissionCheck();
    const router = useRouter();

    return useCallback(async () => {
        if (!(await checkRunPermissions())) return;

        router.push("/run/solo");
    }, [checkRunPermissions, router]);
}
