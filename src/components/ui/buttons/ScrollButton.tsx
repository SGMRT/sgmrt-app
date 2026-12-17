import { ScrollTopIcon } from "@/assets/svgs/svgs";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { radius } from "@/src/design-system/tokens/radius";
import { screenGutter } from "@/src/design-system/tokens/layout";
import { spacing } from "@/src/design-system/tokens/spacing";
import { darkTheme } from "@/src/design-system/themes/dark";
import { duration, easing, pressScale } from "@/src/design-system/tokens/motion";
import { useTabBarHeight } from "../navigation/TabBar";
import { useEffect } from "react";

interface ScrollButtonProps {
    onPress: () => void;
    /**
     * 보일지 말지.
     *
     * 기본값이 true 인 것은 아직 스크롤을 읽지 않는 화면이 남아 있어서다.
     * 새로 붙이는 곳은 useScrollTopButton 이 주는 값을 넘긴다.
     */
    visible?: boolean;
    position?: "bottom-left" | "bottom-right";
    /**
     * 버튼 아래에 깔려 있어 비켜 가야 할 것의 높이.
     *
     * 예전에는 `세이프에어리어 + 50 + 16` 이었다. 50 은 탭 바 높이를
     * 어림한 값인데 탭 바는 그 값이었던 적이 없고, 탭 바가 없는 화면에서도
     * 똑같이 더해져 버튼이 허공에 떠 있었다.
     * 무엇을 비켜 가는지를 받아 그 위에 한 칸(16)만 띄운다.
     *
     * 넘기지 않으면 탭 바를 비켜 간다. 탭 바 높이는 기기마다 다르므로
     * 기본값을 매개변수 자리에 적지 못하고 안에서 꺼낸다.
     */
    bottomInset?: number;
}

export default function ScrollButton({
    onPress,
    visible = true,
    position = "bottom-right",
    bottomInset,
}: ScrollButtonProps) {
    const tabBarHeight = useTabBarHeight();
    const inset = bottomInset ?? tabBarHeight;
    const reduceMotion = useReducedMotion();
    const shown = useSharedValue(visible ? 1 : 0);
    const scale = useSharedValue(1);

    useEffect(() => {
        shown.value = reduceMotion
            ? visible
                ? 1
                : 0
            : withTiming(visible ? 1 : 0, {
                  duration: duration.normal,
                  easing: easing.out,
              });
    }, [visible, reduceMotion, shown]);

    // 나타날 때 조금 커지며 들어온다. 자리에 원래 있던 것이 드러나는 게
    // 아니라 새로 온 것이므로, 투명도만으로는 어디서 왔는지 읽히지 않는다.
    const animatedStyle = useAnimatedStyle(() => ({
        opacity: shown.value,
        transform: [{ scale: (0.9 + shown.value * 0.1) * scale.value }],
    }));

    const press = (down: boolean) => {
        if (reduceMotion) return;
        scale.value = withTiming(down ? pressScale.wide : 1, {
            duration: duration.press,
        });
    };

    return (
        <Animated.View
            pointerEvents={visible ? "auto" : "none"}
            style={[
                styles.container,
                position === "bottom-left"
                    ? { left: screenGutter }
                    : { right: screenGutter },
                { bottom: inset + spacing[16] },
                animatedStyle,
            ]}
        >
            <Pressable
                onPress={onPress}
                onPressIn={() => press(true)}
                onPressOut={() => press(false)}
                style={styles.hit}
                accessibilityRole="button"
                accessibilityLabel="맨 위로"
            >
                <ScrollTopIcon color={darkTheme.ui07} />
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        width: 48,
        height: 48,
        backgroundColor: "rgba(17,17,17,0.8)",
        borderWidth: 1,
        borderColor: darkTheme.ui02,
        position: "absolute",
        zIndex: 10,
        borderRadius: radius.full,
        boxShadow: "0px 2px 6px 0px rgba(0, 0, 0, 0.15)",
    },
    hit: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },
});
