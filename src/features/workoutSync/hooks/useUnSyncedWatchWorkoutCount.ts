import { localWorkoutSyncStore } from "@/src/store/workoutSyncStore";
import { useEffect, useState } from "react";
import { findWatchWorkouts, isImportable } from "../watchWorkouts";

/** 아직 폰 기록으로 옮기지 않은 워치 러닝 수 */
export function useUnSyncedWatchWorkoutCount() {
    const importedWorkoutIds = localWorkoutSyncStore(
        (s) => s.importedWorkoutIds
    );
    const [count, setCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setIsLoading(true);
            try {
                const proxies = await findWatchWorkouts({
                    excludeIds: importedWorkoutIds,
                });
                const flags = await Promise.all(proxies.map(isImportable));
                if (!cancelled) setCount(flags.filter(Boolean).length);
            } catch {
                if (!cancelled) setCount(0);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
    }, [importedWorkoutIds]);

    return { count, isLoading };
}
