import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface LocalWorkoutSyncState {
    /** 폰 기록으로 옮긴 워치 운동 UUID */
    importedWorkoutIds: string[];
    /**
     * 자동으로 옮길 워치 운동의 시작 기준(ms). 처음 연 때로 정한다.
     *
     * 옮긴 목록은 이 기기에만 있다. 앱을 지웠다 깔면 목록이 비어 지난 운동을 또 올리게 되므로,
     * 그 전 운동은 자동으로 올리지 않고 동기화 화면에서 사용자가 고르게 둔다.
     */
    autoImportSince: number | null;
    addImportedId: (id: string) => void;
    removeImportedId: (id: string) => void;
    /** 기준이 없으면 지금으로 정하고 돌려준다 */
    ensureAutoImportSince: () => number;
    reset: () => void;
}

export const localWorkoutSyncStore = create<LocalWorkoutSyncState>()(
    persist(
        (set, get) => ({
            importedWorkoutIds: [],
            autoImportSince: null,
            addImportedId: (id: string) =>
                set((state) =>
                    state.importedWorkoutIds.includes(id)
                        ? state
                        : {
                              importedWorkoutIds: [
                                  ...state.importedWorkoutIds,
                                  id,
                              ],
                          }
                ),
            removeImportedId: (id: string) =>
                set((state) => ({
                    importedWorkoutIds: state.importedWorkoutIds.filter(
                        (x) => x !== id
                    ),
                })),
            ensureAutoImportSince: () => {
                const current = get().autoImportSince;
                if (current != null) return current;
                const now = Date.now();
                set({ autoImportSince: now });
                return now;
            },
            reset: () => set({ importedWorkoutIds: [], autoImportSince: null }),
        }),
        {
            name: "workout-sync.v1",
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);

/** 저장된 값을 다 읽을 때까지 기다린다. 읽기 전에 기준을 정하면 저장된 기준을 덮는다. */
export function whenWorkoutSyncHydrated(): Promise<void> {
    if (localWorkoutSyncStore.persist.hasHydrated()) return Promise.resolve();
    return new Promise((resolve) => {
        const unsub = localWorkoutSyncStore.persist.onFinishHydration(() => {
            unsub();
            resolve();
        });
    });
}
