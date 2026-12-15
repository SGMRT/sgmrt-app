import { Button, ButtonTheme } from "@/src/design-system/atoms/Button";
import { darkTheme } from "@/src/design-system/themes/dark";
import { StyleSheet, View } from "react-native";
import { spacing } from "@/src/design-system/tokens/spacing";
import { screenGutter } from "@/src/design-system/tokens/layout";

/**
 * 화면 맨 아래 붙는 주 행동 버튼이 차지하는 높이.
 *
 * 위아래 여백 12 와 large 버튼 56 을 더한 값이다.
 * 이 줄 위에 무언가를 띄워야 하는 쪽이 값을 적지 말고 이것을 가져다 쓴다.
 */
export const BOTTOM_ACTION_HEIGHT = spacing[12] * 2 + 56;

interface BottomAgreementButtonProps {
    isActive: boolean;
    /**
     * 면의 테마. 기본은 Primary 다.
     *
     * 러닝을 시작하는 버튼만 `run` 을 쓴다. 이 컴포넌트 자체는 "화면 맨 아래
     * 주 행동" 이라는 자리를 뜻할 뿐이고, 그 행동이 무엇인지는 부르는 쪽이 안다.
     */
    theme?: ButtonTheme;
    canPress?: boolean;
    title?: string;
    onPress: () => void;
    topStroke?: boolean;
}

/**
 * 화면 맨 아래 붙는 주 행동 버튼.
 *
 * 조건을 채우기 전에는 못 누르는 상태이고, 채우고 나면 Primary 로 바뀌어
 * 화면에서 유일한 강조가 된다.
 *
 * 못 누르는 상태의 색은 Button 이 정한다.
 * 예전에는 여기서 ui03 을 골라 넘겼는데, 화면마다 고르는 값이 달라
 * 같은 비활성이 서로 다르게 보였다.
 */
export default function BottomAgreementButton({
    isActive,
    canPress = true,
    title = "동의하기",
    onPress,
    topStroke = false,
    theme = "primary",
}: BottomAgreementButtonProps) {
    return (
        <View style={[styles.container, topStroke && styles.topStroke]}>
            <Button
                title={title}
                onPress={onPress}
                size="large"
                theme={theme}
                disabled={!isActive || !canPress}
                block
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingVertical: spacing[12],
        paddingHorizontal: screenGutter,
    },
    topStroke: {
        borderTopWidth: 1,
        borderColor: darkTheme.ui01,
    },
});
