import { SvgProps } from "react-native-svg";
import { ComponentType } from "react";
import { BlurView } from "expo-blur";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withSpring,
    withTiming,
} from "react-native-reanimated";
import { darkTheme } from "@/src/design-system/themes/dark";
import { radius } from "@/src/design-system/tokens/radius";
import {
    floatingActionSize,
    floatingStart,
    floatingGlassBlur,
    floatingGlassSurface,
    floatingRim,
    floatingShadow,
} from "@/src/design-system/tokens/floating";
import {
    duration,
    pressScale,
    spring,
} from "@/src/design-system/tokens/motion";
import { core } from "@/src/design-system/tokens/colors";
import {
    runGlowPool,
    runGradientPressTint,
} from "@/src/design-system/tokens/gradient";


/**
 * 탭 바 옆에 나란히 서는 버튼.
 *
 * 탭은 "어느 화면에 있는가" 이고 이것은 "이 화면에서 무엇을 하는가" 다.
 * 뜻이 다르므로 알약 안에 넣지 않고 떼어 놓되, 면은 같은 유리를 쓴다.
 * 재질이 다르면 떨어뜨려 놓은 것이 아니라 다른 앱에서 온 것처럼 보인다.
 *
 * 알약과 같은 높이의 정사각이고 모서리는 `full` 이라 원이 된다.
 * 모서리를 알약보다 각지게 하면 둘이 같은 줄에 선 것으로 읽히지 않는다.
 */
const ICON_SIZE = 24;

interface TabBarActionProps {
    /**
     * 면의 종류.
     *
     * `glass` 는 알약과 같은 유리다. 그 화면에 딸린 보조 행동에 쓴다.
     * `run` 은 러닝을 시작하는 버튼의 흐르는 면이다. 주 행동 하나에만 쓴다.
     * 둘이 같은 줄에 서면 어느 쪽이 주된 행동인지 면이 먼저 말해 준다.
     */
    variant?: "glass" | "run";
    icon: ComponentType<SvgProps>;
    /**
     * 켜진 상태에서 바뀌는 아이콘.
     *
     * 누름이 무언가를 열고 닫는다면 버튼은 지금 어느 쪽인지 말해야 한다.
     * 주지 않으면 늘 같은 아이콘이고, 그때는 누름이 한 방향으로만 간다는 뜻이다.
     */
    activeIcon?: ComponentType<SvgProps>;
    isActive?: boolean;
    accessibilityLabel: string;
    onPress: () => void;
}

export function TabBarAction({
    variant = "glass",
    icon: Icon,
    activeIcon: ActiveIcon,
    isActive = false,
    accessibilityLabel,
    onPress,
}: TabBarActionProps) {
    const isRun = variant === "run";
    const reduceMotion = useReducedMotion();
    const scale = useSharedValue(1);
    const scaleStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    // 흐르는 면은 색을 한 단계 올릴 자리가 없어, 면 전체를 고르게 눌러 어둡게 한다
    const pressTint = useSharedValue(0);
    const pressTintStyle = useAnimatedStyle(() => ({
        opacity: pressTint.value,
    }));

    const press = (down: boolean) => {
        if (isRun) {
            pressTint.value = withTiming(down ? runGradientPressTint : 0, {
                duration: duration.press,
            });
        }
        if (reduceMotion) return;
        scale.value = down
            ? withTiming(pressScale.wide, { duration: duration.press })
            : withSpring(1, spring.press);
    };

    /**
     * 아이콘 색.
     *
     * 시작 버튼의 면이 Primary 단색이므로 글리프는 검정이다. 밝은 면 위의
     * 글자를 검정으로 두는 것은 이 앱의 Button 이 Primary 면에서 이미
     * 쓰고 있는 방식이다.
     *
     * 한때 면을 어둡게 눌러 앉히고 글리프를 Primary 로 둔 적이 있다.
     * 대비는 좋았으나 버튼이 "라임 버튼" 이 아니라 "검은 버튼에 라임
     * 테가 둘린 것" 으로 읽혔다. 가장 중요한 조작은 제 색을 면으로
     * 가져야 멀리서도 찾을 수 있다.
     */
    const iconColor = isRun ? core.black : darkTheme.ui09;

    return (
        <Animated.View
            style={[isRun ? styles.runShadow : styles.shadow, scaleStyle]}
        >
            <Pressable
                onPress={onPress}
                onPressIn={() => press(true)}
                onPressOut={() => press(false)}
                style={styles.hit}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                accessibilityState={{ expanded: isActive }}
            >
                {isRun ? (
                    <View style={styles.runSurface}>
                        {/* 누르면 면 전체가 고르게 어두워진다.
                            이 막은 면을 자르는 상자 안에 있어야 모서리
                            바깥으로 네모나게 비어져 나오지 않는다. */}
                        <Animated.View
                            style={[
                                StyleSheet.absoluteFill,
                                styles.pressTint,
                                pressTintStyle,
                            ]}
                            pointerEvents="none"
                        />
                        {/* 재생 삼각형은 무게가 왼쪽 변에 몰려 있어 상자
                            가운데에 두면 왼쪽으로 쏠려 보인다. 눈으로
                            가운데에 오도록 오른쪽으로 민다. */}
                        <View style={styles.playNudge}>
                            <Icon
                                color={iconColor}
                                width={ICON_SIZE}
                                height={ICON_SIZE}
                            />
                        </View>
                    </View>
                ) : (
                    <BlurView
                        intensity={floatingGlassBlur}
                        tint="dark"
                        style={styles.surface}
                    >
                        {ActiveIcon ? (
                            <CrossFadeIcon
                                icon={Icon}
                                activeIcon={ActiveIcon}
                                isActive={isActive}
                                color={iconColor}
                            />
                        ) : (
                            <Icon
                                color={iconColor}
                                width={ICON_SIZE}
                                height={ICON_SIZE}
                            />
                        )}
                    </BlurView>
                )}
            </Pressable>
        </Animated.View>
    );
}

/**
 * 두 아이콘이 자리를 바꾼다.
 *
 * 보였다 안 보였다 하면 바뀐 것이 아니라 끊긴 것으로 보인다.
 * 둘 다 그려 두고 겹쳐 놓은 뒤 투명도와 크기로 건넨다.
 * 나가는 쪽은 작아지며 사라지고 들어오는 쪽은 커지며 나타나, 한 아이콘이
 * 다른 것으로 변한 것처럼 읽힌다.
 *
 * 120ms 다. 이 버튼은 자주 눌리므로 전환이 길면 누를 때마다 기다리게 된다.
 */
function CrossFadeIcon({
    icon: Icon,
    activeIcon: ActiveIcon,
    isActive,
    color,
}: {
    icon: ComponentType<SvgProps>;
    activeIcon: ComponentType<SvgProps>;
    isActive: boolean;
    color: string;
}) {
    const reduceMotion = useReducedMotion();
    const t = useSharedValue(isActive ? 1 : 0);
    t.value = reduceMotion
        ? isActive
            ? 1
            : 0
        : withTiming(isActive ? 1 : 0, { duration: duration.fast });

    const base = useAnimatedStyle(() => ({
        opacity: 1 - t.value,
        transform: [{ scale: 0.25 + (1 - t.value) * 0.75 }],
    }));
    const active = useAnimatedStyle(() => ({
        opacity: t.value,
        transform: [{ scale: 0.25 + t.value * 0.75 }],
    }));

    return (
        <View style={styles.iconSlot}>
            <Animated.View style={[styles.iconLayer, base]}>
                <Icon
                    color={color}
                    width={ICON_SIZE}
                    height={ICON_SIZE}
                />
            </Animated.View>
            <Animated.View style={[styles.iconLayer, active]}>
                <ActiveIcon
                    color={color}
                    width={ICON_SIZE}
                    height={ICON_SIZE}
                />
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    shadow: {
        width: floatingActionSize,
        height: floatingActionSize,
        borderRadius: radius.full,
        boxShadow: floatingShadow,
    },
    // 탭과 다른 모양이라야 "줄 안의 한 칸" 으로 읽히지 않는다.
    // 빛은 자르지 않는 이 바깥 뷰가 드리운다 — 안쪽이 겸하면
    // iOS 에서 overflow: hidden 이 번짐까지 함께 잘라낸다.
    runShadow: {
        width: floatingStart.width,
        height: floatingStart.height,
        borderRadius: radius.full,
        boxShadow: runGlowPool,
    },
    hit: {
        flex: 1,
    },
    /**
     * Primary 단색 면.
     *
     * 한때 그라디언트가 흐르고 가운데가 어두웠다. 면이 여러 밝기를 가지면
     * 그 자체로 눈길을 끌지만, 탭 바 한가운데에서 늘 서 있는 버튼에는
     * 과했다. 단색이면 멀리서도 색 하나로 찾아지고, 가까이서 봐도
     * 다른 것과 겨루지 않는다.
     */
    playNudge: {
        transform: [{ translateX: 1.5 }],
    },
    runSurface: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: core.primary,
        borderRadius: radius.full,
        overflow: "hidden",
    },
    pressTint: {
        backgroundColor: core.black,
    },
    surface: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.full,
        overflow: "hidden",
        backgroundColor: floatingGlassSurface,
        borderWidth: 1,
        borderColor: floatingRim,
    },
    iconSlot: {
        width: ICON_SIZE,
        height: ICON_SIZE,
    },
    iconLayer: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
    },
});
