// src/store/weeklyGoal.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * 이번 주에 달리기로 한 거리(km).
 *
 * 서버에 목표라는 것이 없다. 이 값은 기기에만 산다. 그래서 기기를 바꾸면
 * 따라오지 않지만, 목표는 "남에게 보고하는 수치" 가 아니라 "내가 나에게
 * 건 약속" 이라 그 편이 맞다. 서버가 생기면 이 store 뒤에 붙이면 된다.
 *
 * 주마다 값을 새로 받지 않는다. 한 번 정하면 다음 주에도 같은 목표가 선다.
 * 매주 다시 정하게 하면 목표를 세우는 일 자체가 할 일이 되어, 바쁜 주에
 * 목표가 비고 그러면 목표가 있다는 것조차 잊는다.
 */
interface WeeklyGoalState {
    /** 아직 정하지 않았으면 null. 카드가 권하는 모습으로 선다. */
    targetKm: number | null;
    setTargetKm: (km: number) => void;
    clearTarget: () => void;
}

/**
 * 목표로 고를 수 있는 폭.
 *
 * 1km 아래는 목표라고 부를 것이 못 되고, 주 200km 는 엘리트 선수의 양이라
 * 그 위는 잘못 눌러서 올라간 값일 가능성이 더 크다.
 */
export const WEEKLY_GOAL_MIN_KM = 1;
export const WEEKLY_GOAL_MAX_KM = 200;

/**
 * 처음 권하는 값.
 *
 * 주 3회 × 3km 쯤이다. 달리기를 막 시작한 사람이 한 주 안에 닿을 수 있고,
 * 이미 달리던 사람은 작다고 느껴 곧바로 제 숫자로 올린다. 목표의 첫 값은
 * 맞히는 것보다 **손대게 만드는 것**이 중요하다. 너무 크면 첫 주에 지고
 * 시작해서 다시 열어 보지 않는다.
 */
export const WEEKLY_GOAL_DEFAULT_KM = 10;

export const useWeeklyGoal = create<WeeklyGoalState>()(
    persist(
        (set) => ({
            targetKm: null,
            setTargetKm: (km) =>
                set({
                    targetKm: Math.round(
                        Math.max(WEEKLY_GOAL_MIN_KM, Math.min(WEEKLY_GOAL_MAX_KM, km))
                    ),
                }),
            clearTarget: () => set({ targetKm: null }),
        }),
        {
            name: "weekly-goal",
            storage: createJSONStorage(() => AsyncStorage),
            version: 1,
        }
    )
);
