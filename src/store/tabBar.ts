import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { create } from "zustand";

/**
 * 탭 바를 잠시 감추라는 요청.
 *
 * 탭 바는 탭 묶음(`(tabs)/_layout`)이 한 번만 그린다. 화면마다 따로
 * 그리던 때는 화면이 넘어갈 때 탭 바도 그 화면에 실려 함께 밀려갔다.
 * 자리를 화면 밖으로 옮겼으니, 감출 일이 있는 화면은 여기에 알린다.
 */
interface TabBarState {
    hidden: boolean;
    setHidden: (hidden: boolean) => void;
}

export const useTabBarState = create<TabBarState>((set) => ({
    hidden: false,
    setHidden: (hidden) => set({ hidden }),
}));

/**
 * 이 화면이 보이는 동안 `hidden` 이면 탭 바를 감춘다.
 * 화면을 떠나면 되돌린다. 다른 화면의 요청을 덮지 않도록 포커스에 묶는다.
 */
export function useHideTabBar(hidden: boolean) {
    const setHidden = useTabBarState((s) => s.setHidden);
    useFocusEffect(
        useCallback(() => {
            setHidden(hidden);
            return () => setHidden(false);
        }, [hidden, setHidden]),
    );
}
