import { MapIcon, ProfileIcon, StatsIcon } from "@/assets/svgs/svgs";
import { SvgProps } from "react-native-svg";
import { darkTheme } from "@/src/design-system/themes/dark";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { usePathname, useRouter } from "expo-router";
import { ComponentType, memo } from "react";
import { BlurView } from "expo-blur";
import {
    Pressable,
    StyleProp,
    StyleSheet,
    View,
    ViewStyle,
} from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withSpring,
    withTiming,
} from "react-native-reanimated";
import {
    duration,
    pressScale,
    spring,
} from "@/src/design-system/tokens/motion";

/** 탭 한 칸의 높이. 아이콘을 누르는 면적이다. */
const TAB_HEIGHT = 64;

/**
 * 블러의 세기와 그 위에 까는 면.
 *
 * 블러만 걸면 밝은 내용이 지나갈 때 아이콘이 묻힌다.
 * 화면 배경색을 옅게 깔아 바닥을 지키되, 뒤가 비치는 정도는 남긴다.
 * 위쪽 TopBlurView 가 4 를 쓰는데 그쪽은 그라데이션이 같이 깔려 있어
 * 더 약해도 된다. 여기는 아이콘을 받쳐야 해서 조금 더 준다.
 */
const BLUR_INTENSITY = 24;
const TAB_BAR_SURFACE = "rgba(17, 17, 17, 0.72)";

/**
 * 고른 탭 뒤에 까는 빛.
 *
 * 처음에는 44 짜리 원을 옅게 깔았는데, 옅어도 테두리가 또렷해
 * 빛이 아니라 알약 배지로 읽혔다. 빛은 가장자리가 없어야 한다.
 *
 * 원은 작게 두고(24) 번짐을 그림자가 맡는다. 그림자는 바깥으로 갈수록
 * 옅어지므로 경계가 생기지 않는다. 원 자체는 거의 투명해서
 * 아이콘 뒤에 깔린 바닥이 아니라 아이콘이 내는 빛으로 보인다.
 */
const SPOTLIGHT_SIZE = 24;
const SPOTLIGHT_COLOR = "rgba(226, 255, 0, 0.10)";
const SPOTLIGHT_GLOW = "0px 0px 14px 0px rgba(226, 255, 0, 0.30)";
/** 아래쪽 여백. 두 변형이 같이 쓴다. */
const TAB_BAR_PADDING_BOTTOM = spacing[6];
/**
 * 둥근 윗면을 가진 변형만 위에 더 갖는 여백.
 *
 * 16 일 때는 아이콘 위가 36, 아래가 26 으로 위가 무거웠다.
 * 8 로 내리면 위 28 아래 26 이 되어 아이콘이 줄 가운데에 앉는다.
 */
const TAB_BAR_PADDING_TOP = spacing[8];

/**
 * 탭 바가 화면 아래에서 차지하는 높이.
 *
 * 탭 바는 absolute 로 떠 있어 아래 내용을 가린다.
 * 가려지면 안 되는 내용을 둔 화면은 이 값만큼 아래를 비워 둔다.
 *
 * `topRound` 를 켠 기본 모습의 값이다. 끄면 위 여백이 없어
 * TAB_BAR_HEIGHT_FLAT 만큼만 차지한다. 지금 끄고 쓰는 곳은 지도 탭 하나뿐인데,
 * 지도는 아래를 비워 둘 내용이 없어 이 값을 쓰지 않는다.
 */
export const TAB_BAR_HEIGHT =
    TAB_BAR_PADDING_TOP + TAB_HEIGHT + TAB_BAR_PADDING_BOTTOM;
export const TAB_BAR_HEIGHT_FLAT = TAB_HEIGHT + TAB_BAR_PADDING_BOTTOM;

interface TabBarProps {
    position?: "bottom" | "top" | null;
    style?: StyleProp<ViewStyle>;
    topRound?: boolean;
}

export default memo(function TabBar({
    position,
    style,
    topRound = true,
}: TabBarProps) {
    const pathname = usePathname();
    const router = useRouter();

    const tabs = [
        { name: "stats", icon: StatsIcon, path: "/stats" },
        { name: "home", icon: MapIcon, path: "/home" },
        { name: "profile", icon: ProfileIcon, path: "/profile" },
    ];

    return (
        /* 뒤가 비치게 둔다.
           불투명한 띠로 두면 아래로 흐르는 내용이 줄 끝에서 뚝 사라져,
           더 있는지 다 본 것인지 알 수 없다. 비쳐 보이면 "아래로 더 있다" 가
           스스로 드러난다.

           면 색은 그대로 쓰되 투명도를 둔다. 블러만으로는 밝은 내용이
           지나갈 때 아이콘이 묻히므로, 옅은 면을 깔아 글자와 아이콘의
           바닥을 지켜 준다. */
        <BlurView
            intensity={BLUR_INTENSITY}
            tint="dark"
            style={[
                styles.container,
                position === "bottom" && styles.bottom,
                topRound && styles.topRound,
                style,
            ]}
        >
            {tabs.map((tab) => {
                const isActive = pathname.includes(tab.path);
                return (
                    <Tab
                        key={tab.name}
                        icon={tab.icon}
                        isActive={isActive}
                        onPress={() => router.navigate(tab.path as any)}
                    />
                );
            })}
        </BlurView>
    );
});

/**
 * 탭 한 칸.
 *
 * 누르면 아이콘이 줄었다 스프링으로 돌아온다.
 * 이미 보고 있는 탭을 눌렀을 때는 화면이 바뀌지 않으므로,
 * 누름 표시가 없으면 눌린 것인지 앱이 멈춘 것인지 알 수 없다.
 *
 * 색은 누름에 따라 바꾸지 않는다. 여기서 색은 지금 어느 화면에 있는지를
 * 뜻하고, 그 뜻을 손가락 아래에서 잠깐 흔들면 읽는 사람이 헷갈린다.
 */
function Tab({
    icon: Icon,
    isActive,
    onPress,
}: {
    icon: ComponentType<SvgProps>;
    isActive: boolean;
    onPress: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const scale = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const press = (down: boolean) => {
        if (reduceMotion) return;
        scale.value = down
            ? withTiming(pressScale.compact, { duration: duration.press })
            : withSpring(1, spring.press);
    };

    return (
        <Pressable
            onPress={onPress}
            onPressIn={() => press(true)}
            onPressOut={() => press(false)}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
        >
            {/* 고른 탭 뒤에 은은한 빛을 깐다.
                색만으로도 어느 탭인지 알 수 있지만, 이 줄은 늘 떠 있어
                눈이 익어 버린다. 빛이 아이콘을 바닥에서 들어올려
                훑을 때 먼저 걸린다.

                번짐은 그림자가 맡는다. 면으로 깔면 알약 버튼이 되어
                "고른 상태" 가 아니라 "누를 것" 으로 읽힌다. */}
            {isActive && <View style={styles.spotlight} pointerEvents="none" />}
            <Animated.View style={animatedStyle}>
                <Icon
                    color={isActive ? darkTheme.primary : darkTheme.ui07}
                    width={24}
                    height={24}
                />
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    tab: {
        flex: 1,
        height: TAB_HEIGHT,
        justifyContent: "center",
        alignItems: "center",
    },
    spotlight: {
        position: "absolute",
        width: SPOTLIGHT_SIZE,
        height: SPOTLIGHT_SIZE,
        borderRadius: radius.full,
        backgroundColor: SPOTLIGHT_COLOR,
        boxShadow: SPOTLIGHT_GLOW,
    },
    container: {
        paddingBottom: TAB_BAR_PADDING_BOTTOM,
        flexDirection: "row",
        width: "100%",
        backgroundColor: TAB_BAR_SURFACE,
        overflow: "hidden",
        justifyContent: "space-between",
        alignItems: "center",

        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
    },
    topRound: {
        paddingTop: TAB_BAR_PADDING_TOP,
        borderColor: darkTheme.ui01,
        borderTopWidth: 1,
        borderTopStartRadius: radius["2xl"],
        borderTopEndRadius: radius["2xl"],
    },
    bottom: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
    },
});
