import { CourseResponse } from "@/src/apis/types/course";
import { BottomModal } from "@/src/components/ui";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { View } from "react-native";
import { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomCourseInfoModal from "./courseInfo/BottomCourseInfoModal/BottomCourseInfoModal";

interface HomeBottomModalProps {
    bottomSheetRef: React.RefObject<BottomSheetModal | null>;
    heightVal?: SharedValue<number>;
    modalType: "all" | "my" | "list";
    activeCourse: CourseResponse | null;
    courses: CourseResponse[];
    onClickCourse: (course: CourseResponse) => void;
    onClickCourseInfo: (course: CourseResponse) => void;
    onClose?: () => void;
    onChange?: (index: number) => void;
    backdrop?: boolean;
    backdropOpacity?: number;
}

export const HomeBottomModal = ({
    bottomSheetRef,
    heightVal = undefined,
    activeCourse,
    onClose = () => {},
    onChange,
    backdrop = true,
    backdropOpacity = 0.4,
}: HomeBottomModalProps) => {
    const insets = useSafeAreaInsets();
    return (
        <BottomModal
            bottomSheetRef={bottomSheetRef}
            heightVal={heightVal}
            onDismiss={onClose}
            onChange={onChange}
            // 이 시트는 "고스트와 러닝" 이라는 주 행동을 달고 열린다.
            // 그동안 탭 바는 숨으므로 비켜 갈 것이 없다.
            bottomInset={0}
            backdrop={backdrop}
            backdropOpacity={backdropOpacity}
        >
            {/* 이 시트는 탭 바를 숨기고 화면 바닥까지 내려오므로
                홈 인디케이터 자리를 제 여백으로 직접 비워 둬야 한다.
                비켜 가는 몫을 bottomInset 에 맡기던 때는 시트가 그만큼
                떠 있어 필요 없었는데, 0 으로 내리면서 주 행동이 화면
                가장자리에 붙어 버렸다. */}
            <View style={{ paddingBottom: insets.bottom }}>
                <BottomCourseInfoModal
                    bottomSheetRef={bottomSheetRef}
                    course={activeCourse ?? null}
                />
            </View>
        </BottomModal>
    );
};
