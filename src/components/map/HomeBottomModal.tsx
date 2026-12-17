import { CourseResponse } from "@/src/apis/types/course";
import { BottomModal } from "@/src/components/ui";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { SharedValue } from "react-native-reanimated";
import BottomCourseInfoModal from "./courseInfo/BottomCourseInfoModal/BottomCourseInfoModal";
import { spacing } from "@/src/design-system/tokens/spacing";
import { View } from "react-native";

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
    return (
        <BottomModal
            bottomSheetRef={bottomSheetRef}
            heightVal={heightVal}
            onDismiss={onClose}
            onChange={onChange}
            // 다른 시트와 같이 화면 맨 아래까지 내려온다.
            // 홈 표시줄 자리는 BottomModal 이 시트 안쪽 여백으로 비켜 준다.
            backdrop={backdrop}
            backdropOpacity={backdropOpacity}
        >
            {/* 시트가 제 내용과 두는 아래 여백. 다른 시트와 같은 28 이다. */}
            <View style={{ paddingBottom: spacing[28] }}>
                <BottomCourseInfoModal
                    bottomSheetRef={bottomSheetRef}
                    course={activeCourse ?? null}
                />
            </View>
        </BottomModal>
    );
};
