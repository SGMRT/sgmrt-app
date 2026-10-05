import { create } from "zustand";

/**
 * 코스 목록 시트의 여닫음.
 *
 * 시트는 지도 화면이 그리고, 그것을 여는 `코스` 탭은 모든 화면의 탭 바에 선다.
 * 탭이 눌린 자리와 시트가 사는 자리가 달라, 둘을 잇는 신호는 화면 밖에 둔다.
 *
 * 여닫으라는 **신호**는 켜고 끄는 값이 아니라 올라가는 수다. 값으로 두면
 * 시트가 손으로 쓸려 닫힌 뒤 같은 값을 다시 넣어도 바뀐 것이 없어 열리지 않는다.
 * 수는 누를 때마다 달라지므로 몇 번을 눌러도 그때마다 전해진다.
 */
interface CourseSheetState {
    /** 시트가 지금 열려 있는지. 시트 자신만 적는다. */
    isOpen: boolean;
    openSignal: number;
    closeSignal: number;
    setOpen: (open: boolean) => void;
    requestOpen: () => void;
    requestClose: () => void;
}

export const useCourseSheet = create<CourseSheetState>((set) => ({
    isOpen: false,
    openSignal: 0,
    closeSignal: 0,
    setOpen: (open) => set({ isOpen: open }),
    requestOpen: () => set((s) => ({ openSignal: s.openSignal + 1 })),
    requestClose: () => set((s) => ({ closeSignal: s.closeSignal + 1 })),
}));
