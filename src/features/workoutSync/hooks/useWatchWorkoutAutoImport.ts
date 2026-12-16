import { hasAskedHealthKit } from "@/src/features/permission/useAppPermissions";
import {
    localWorkoutSyncStore,
    whenWorkoutSyncHydrated,
} from "@/src/store/workoutSyncStore";
import { saveRunning } from "@/src/utils/runUtils";
import { captureError, ERROR_PRIORITY } from "@/src/utils/sentryTools";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { buildWatchRun, findWatchWorkouts, WatchRun } from "../watchWorkouts";

export interface WatchAutoImportOptions {
    /** 기록 목록에 쓸 지도 썸네일을 만든다. 실패하면 null(썸네일 없이 저장). */
    captureThumbnail: (run: WatchRun) => Promise<string | null>;
    /** 하나 이상 옮겼을 때 */
    onImported: (count: number) => void;
}

/**
 * 워치에서만 뛴 러닝을 폰 기록으로 옮긴다. 앱을 열거나 앱으로 돌아올 때 돈다.
 *
 * - 건강 권한을 아직 묻지 않았으면 하지 않는다. 앱을 열자마자 권한 창을 띄우지 않으려고.
 * - 이 기기에서 처음 연 뒤에 시작한 운동만 옮긴다(`autoImportSince`). 그 전 것은 동기화 화면에서 고른다.
 * - 경로가 아직 건강 앱에 안 들어온 운동은 건너뛰고 다음에 다시 본다.
 */
export function useWatchWorkoutAutoImport({
    captureThumbnail,
    onImported,
}: WatchAutoImportOptions) {
    const optionsRef = useRef({ captureThumbnail, onImported });
    optionsRef.current = { captureThumbnail, onImported };
    const runningRef = useRef(false);

    useEffect(() => {
        if (Platform.OS !== "ios") return;

        const importOnce = async () => {
            if (runningRef.current) return;
            runningRef.current = true;
            try {
                if (!(await hasAskedHealthKit())) return;
                await whenWorkoutSyncHydrated();
                const store = localWorkoutSyncStore.getState();
                const since = new Date(store.ensureAutoImportSince());
                const proxies = await findWatchWorkouts({
                    excludeIds: store.importedWorkoutIds,
                    since,
                });

                let imported = 0;
                // 오래된 것부터 올려 기록 순서가 뛴 순서와 같게 한다.
                for (const proxy of [...proxies].reverse()) {
                    const run = await buildWatchRun(proxy);
                    if (!run) continue;
                    const thumbnailUri =
                        await optionsRef.current.captureThumbnail(run);
                    try {
                        await saveRunning({ ...run, thumbnailUri });
                        localWorkoutSyncStore
                            .getState()
                            .addImportedId(run.workoutId);
                        imported += 1;
                    } catch (e) {
                        // 다음에 앱을 열 때 다시 시도한다.
                        captureError(
                            "watchSync.autoImport.save",
                            e,
                            { distanceM: run.userDashboardData.totalDistance },
                            { where: "watchSync" },
                            ERROR_PRIORITY.LOW
                        );
                    }
                }
                if (imported > 0) optionsRef.current.onImported(imported);
            } catch (e) {
                captureError(
                    "watchSync.autoImport",
                    e,
                    undefined,
                    { where: "watchSync" },
                    ERROR_PRIORITY.LOW
                );
            } finally {
                runningRef.current = false;
            }
        };

        importOnce();
        const sub = AppState.addEventListener("change", (state) => {
            if (state === "active") importOnce();
        });
        return () => sub.remove();
    }, []);
}
