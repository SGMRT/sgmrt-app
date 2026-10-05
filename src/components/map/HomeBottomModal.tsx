import { CourseResponse } from "@/src/apis/types/course";
import { BottomModal } from "@/src/components/ui";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomCourseInfoModal from "./courseInfo/BottomCourseInfoModal/BottomCourseInfoModal";
import { floatingGap } from "@/src/design-system/tokens/floating";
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
    const insets = useSafeAreaInsets();
    return (
        <BottomModal
            bottomSheetRef={bottomSheetRef}
            heightVal={heightVal}
            onDismiss={onClose}
            onChange={onChange}
            // 이 시트는 "고스트와 러닝" 이라는 주 행동을 달고 열린다.
            // 그동안 탭 바는 숨으므로 비켜 갈 것이 없고, 떠 있는 카드로서
            // 제 몫의 간격만 바닥에 둔다.
            //
            // 예전에는 0 이었고 홈 인디케이터 자리를 시트 안쪽 여백으로
            // 비워 뒀다. 시트가 카드가 되면서 그 몫이 바깥으로 나왔다.
            // 안팎 두 곳이 같은 일을 하면 한쪽만 고쳐진다.
            bottomInset={insets.bottom + floatingGap}
            backdrop={backdrop}
            backdropOpacity={backdropOpacity}
        >
            {/* 카드 안쪽 아래 여백.
                예전에는 홈 인디케이터를 비켜 가는 몫(세이프에어리어)이었다.
                시트가 떠 있는 카드가 되며 그 몫은 bottomInset 으로 옮겨 갔고,
                여기 남는 것은 카드가 제 내용과 두는 사이다.
                값은 다른 시트들이 이미 쓰고 있는 28 이다. */}
            <View style={{ paddingBottom: spacing[28] }}>
                <BottomCourseInfoModal
                    bottomSheetRef={bottomSheetRef}
                    course={activeCourse ?? null}
                />
            </View>
        </BottomModal>
    );
};
