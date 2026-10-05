import { Flag2Icon, MapIcon, ProfileIcon, StatsIcon } from "@/assets/svgs/svgs";
import Svg, {
    Defs,
    RadialGradient,
    Rect,
    Stop,
    SvgProps,
} from "react-native-svg";
import { darkTheme } from "@/src/design-system/themes/dark";
import { core } from "@/src/design-system/tokens/colors";
import { radius } from "@/src/design-system/tokens/radius";
import { screenGutter } from "@/src/design-system/tokens/layout";
import { spacing } from "@/src/design-system/tokens/spacing";
import {
    floatingBarHeight,
    floatingBarBottom,
    floatingGap,
    floatingGlassBlur,
    floatingGlassSurface,
    floatingRim,
    floatingShadow,
    floatingStart,
} from "@/src/design-system/tokens/floating";
import { usePathname, useRouter } from "expo-router";
import { ComponentType, memo, ReactNode } from "react";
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
import { Typography } from "../display/Typography";
import { TabBarAction } from "./TabBarAction";
import { PlayIcon } from "@/assets/svgs/svgs";
import { useStartRun } from "@/src/features/run/hooks/useStartRun";
import { useCourseSheet } from "@/src/store/courseSheet";



/** 아이콘과 라벨 사이. */
const ICON_LABEL_GAP = spacing[4];
const ICON_SIZE = 24;




/**
 * 고른 탭 뒤에 까는 빛.
 *
 * 예전에는 옅은 원판을 깔고 그 바깥에 그림자로 번짐을 줬다.
 * 화면에서 재어 보니 중심에서 반지름 12 까지 밝기가 **완전히 평평**하다가
 * 거기서 뚝 떨어졌다. 원판은 아무리 옅어도 제 가장자리를 갖고,
 * 번짐은 그 바깥에만 생기므로 경계가 지워지지 않는다.
 * 옅게 하면 흐려질 뿐 테두리가 사라지지는 않는다.
 *
 * 빛에는 평평한 구간이 없다. 중심이 가장 밝고 바깥으로 갈수록 끊김 없이
 * 옅어진다. 그 모양은 선형으로 만들 수 없어 방사형 그라데이션으로 그린다.
 *
 * 크기는 48 이다. 아이콘 중심이 알약 윗면에서 22.5 라, 반지름이 그보다 크면
 * 빛의 위쪽이 유리 모서리에 잘린다. 24 로 두면 가장자리에 닿을 즈음 이미
 * 알파가 0.008 이라 잘려도 보이지 않는다. 더 멀리 퍼뜨리려면 빛이
 * 알약 밖으로 나가야 하고, 그러면 알약의 실루엣도 함께 번진다.
 */
const SPOTLIGHT_SIZE = 48;
/**
 * 빛도 고른 탭과 같은 흰색이다.
 *
 * 라임이었다. 고른 탭이 라임이던 때는 아이콘과 빛이 같은 색이라
 * 아이콘이 제 빛을 내는 것으로 보였다. 고른 탭이 흰색이 되자 라임 빛은
 * 흰 아이콘 뒤에 깔린 **다른 색**이 되어, 아이콘 가장자리가 노랗게 물들었다.
 *
 * 이제 라임은 가운데 시작 버튼 하나만 쓴다. 탭 바에서 색이 뜻하는 것이
 * 하나로 줄어든다 — 라임은 "달린다", 흰색은 "지금 여기".
 */
const SPOTLIGHT_COLOR = "#FFFFFF";
/**
 * 가운데에서 바깥으로 가며 옅어지는 차례.
 *
 * 처음 세 칸이 가파르고 뒤로 갈수록 완만하다. 고르게 떨어뜨리면
 * 가장자리가 어디인지 눈에 잡혀 다시 원이 된다.
 *
 * 흰색으로 바꾸며 봉우리를 0.16 에서 0.12 로 내렸다. 흰빛은 어두운 유리
 * 위에서 라임보다 세게 들어와, 같은 알파로 두면 빛이 아니라 얼룩이 된다.
 * 비율은 그대로 두고 전체를 0.75 배 했다.
 */
const SPOTLIGHT_STOPS = [
    { offset: 0, opacity: 0.12 },
    { offset: 0.2, opacity: 0.085 },
    { offset: 0.4, opacity: 0.048 },
    { offset: 0.62, opacity: 0.021 },
    { offset: 0.82, opacity: 0.006 },
    { offset: 1, opacity: 0 },
] as const;

/**
 * 탭 바가 화면 아래에서 차지하는 높이.
 *
 * 탭 바는 떠 있어 아래 내용을 가린다. 가려지면 안 되는 내용을 둔 화면은
 * 이만큼 아래를 비워 둔다.
 *
 * 한때 세이프에어리어를 더해 기기마다 달랐다. iOS 독에 맞추면서
 * 바닥에서 17 로 고정됐고, 독이 그러듯 홈 인디케이터와 같은 자리를 쓴다.
 * 훅으로 남겨 두는 것은 부르는 쪽을 고치지 않기 위해서다.
 */
export function useTabBarHeight() {
    return floatingBarBottom + floatingBarHeight;
}


interface TabBarProps {
    style?: StyleProp<ViewStyle>;
}

/**
 * 시작 버튼 왼쪽에 서는 칸과 오른쪽에 서는 칸.
 *
 * 한때 칸 수가 화면마다 셋이거나 넷이었다. `내 코스` 가 지도 탭에만 있어,
 * 탭을 옮기면 줄에서 칸 하나가 나타났다 사라졌다. 사라지는 칸이 있으면
 * 나머지 칸의 자리도 함께 움직여, 같은 탭이 화면마다 다른 곳에 선다.
 * 탭 바는 어디서든 같은 것이 같은 자리에 있어야 손이 기억한다.
 *
 * 그래서 넷을 고정한다. `코스` 는 화면이 아니라 지도 위에 열리는 목록이지만,
 * 어느 화면에서 눌러도 지도로 가 목록을 연다. 가는 곳이 늘 같으면
 * 화면인지 시트인지는 누르는 사람에게 중요하지 않다.
 */
const leftTabs = [
    { name: "stats", label: "기록", icon: StatsIcon, path: "/stats" },
] as const;
const rightTabs = [
    { name: "home", label: "지도", icon: MapIcon, path: "/home" },
    { name: "profile", label: "내 정보", icon: ProfileIcon, path: "/profile" },
] as const;

/**
 * 시작 버튼이 서는 칸의 너비.
 *
 * 버튼(64) 양옆에 사이를 한 칸씩 둔다. 탭이 버튼에 바짝 붙으면
 * 버튼이 탭 줄의 한 칸처럼 읽혀, 화면을 옮기는 것으로 오해하게 된다.
 */
const START_SLOT = floatingStart.width + floatingGap * 2;

export default memo(function TabBar({ style }: TabBarProps) {
    const pathname = usePathname();
    const router = useRouter();
    const startRun = useStartRun();

    const courseSheetOpen = useCourseSheet((s) => s.isOpen);
    const requestOpenCourses = useCourseSheet((s) => s.requestOpen);
    const requestCloseCourses = useCourseSheet((s) => s.requestClose);

    const isOnMap = pathname.includes("/home");

    /**
     * 코스 목록을 여닫는다.
     *
     * 지도에 있으면 그 자리에서 여닫고, 다른 화면에 있으면 지도로 간 뒤 연다.
     * 목록은 지도 위의 코스를 고르는 것이라 지도 없이 열 자리가 없다.
     */
    const onPressCourses = () => {
        if (isOnMap && courseSheetOpen) {
            requestCloseCourses();
            return;
        }
        if (!isOnMap) router.navigate("/home");
        requestOpenCourses();
    };

    const renderTab = (tab: (typeof leftTabs)[number] | (typeof rightTabs)[number]) => (
        <Tab
            key={tab.name}
            icon={tab.icon}
            label={tab.label}
            /* 지도 탭은 목록이 열려 있는 동안 꺼진다.
               둘 다 켜지면 같은 색이 서로 다른 두 가지를 뜻하게 되어,
               지금 보고 있는 것이 지도인지 목록인지 색으로는 알 수 없다. */
            isActive={
                pathname.includes(tab.path) &&
                !(tab.name === "home" && courseSheetOpen)
            }
            onPress={() => router.navigate(tab.path as any)}
        />
    );

    return (
        /* 떠 있는 것이 둘일 수 있다. 바깥은 자리만 잡고, 그림자는 각자 진다.
           바깥이 한꺼번에 지면 알약과 버튼 사이 빈 자리에도 그림자가 깔린다. */
        <View style={[styles.bar, { bottom: floatingBarBottom }, style]}>
            {/* 그림자와 유리를 두 겹으로 나눈다.
                iOS 에서 overflow: hidden 은 그림자까지 함께 잘라내므로,
                블러를 둥글게 자르는 일과 그림자를 드리우는 일을 한 뷰가 겸할 수 없다. */}
            <Pill style={styles.grow}>
                <View style={styles.tabGroup}>
                    {leftTabs.map(renderTab)}
                    <Tab
                        /* 선으로 그린 깃발이다. `FlagIcon` 은 깃폭이 통째로
                           채워져 있어, 윤곽만 그린 다른 세 탭과 결이 달랐다.
                           고른 탭을 색으로 나타내는 줄에서 혼자 면을 가지면
                           꺼져 있을 때도 켜진 것처럼 무겁게 보인다. */
                        icon={Flag2Icon}
                        label="코스"
                        /* 목록은 지도 위에만 있다. 지도를 떠나면 꺼진 것으로
                           보여야, 다른 화면에서 켜진 탭이 둘이 되지 않는다. */
                        isActive={isOnMap && courseSheetOpen}
                        onPress={onPressCourses}
                    />
                </View>
                {/* 시작 버튼이 앉을 자리. 탭이 그 밑으로 들어가지 않게 비워 둔다. */}
                <View style={styles.startSlot} />
                <View style={styles.tabGroup}>{rightTabs.map(renderTab)}</View>
            </Pill>
            {/* 시작 버튼은 알약 한가운데에 선다.
                알약이 화면 폭을 채우므로 곧 화면의 한가운데다.
                탭들과 뜻이 갈리는 것은 자리가 아니라 면이 맡는다 —
                탭은 아이콘과 글자뿐이고 이것만 제 면과 빛을 갖는다. */}
            <View style={styles.startAction} pointerEvents="box-none">
                <TabBarAction
                    variant="run"
                    icon={PlayIcon}
                    accessibilityLabel="러닝 시작"
                    onPress={startRun}
                />
            </View>
        </View>
    );
});

/**
 * 탭을 담는 유리 알약.
 *
 * 그림자와 유리를 두 겹으로 나눈다. iOS 에서 overflow: hidden 은 그림자까지
 * 함께 잘라내므로, 블러를 둥글게 자르는 일과 그림자를 드리우는 일을
 * 한 뷰가 겸할 수 없다.
 */
function Pill({
    children,
    style,
}: {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
}) {
    return (
        <View style={[styles.pillShadow, style]}>
            <BlurView
                intensity={floatingGlassBlur}
                tint="dark"
                style={styles.pill}
            >
                {children}
            </BlurView>
        </View>
    );
}

/**
 * 탭 한 칸.
 *
 * 누르면 아이콘과 라벨이 한 덩어리로 줄었다 스프링으로 돌아온다.
 * 이미 보고 있는 탭을 눌렀을 때는 화면이 바뀌지 않으므로,
 * 누름 표시가 없으면 눌린 것인지 앱이 멈춘 것인지 알 수 없다.
 *
 * 색은 누름에 따라 바꾸지 않는다. 여기서 색은 지금 어느 화면에 있는지를
 * 뜻하고, 그 뜻을 손가락 아래에서 잠깐 흔들면 읽는 사람이 헷갈린다.
 */
function Tab({
    icon: Icon,
    label,
    isActive,
    onPress,
}: {
    icon: ComponentType<SvgProps>;
    label: string;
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
            accessibilityLabel={label}
            accessibilityState={{ selected: isActive }}
        >
            <Animated.View style={[styles.tabContent, animatedStyle]}>
                <View style={styles.iconSlot}>
                    {/* 고른 탭 뒤에 은은한 빛을 깐다.
                        색과 라벨만으로도 어느 탭인지 알 수 있지만,
                        빛이 아이콘을 바닥에서 들어올려 훑을 때 먼저 걸린다.

                        번짐은 그림자가 맡는다. 면으로 깔면 알약 안에
                        또 알약이 생겨 "고른 상태" 가 아니라 "누를 것" 으로 읽힌다. */}
                    {isActive && (
                        <Svg
                            pointerEvents="none"
                            style={styles.spotlight}
                            width={SPOTLIGHT_SIZE}
                            height={SPOTLIGHT_SIZE}
                        >
                            <Defs>
                                <RadialGradient id="tabSpotlight">
                                    {SPOTLIGHT_STOPS.map((s) => (
                                        <Stop
                                            key={s.offset}
                                            offset={s.offset}
                                            stopColor={SPOTLIGHT_COLOR}
                                            stopOpacity={s.opacity}
                                        />
                                    ))}
                                </RadialGradient>
                            </Defs>
                            <Rect
                                x="0"
                                y="0"
                                width="100%"
                                height="100%"
                                fill="url(#tabSpotlight)"
                            />
                        </Svg>
                    )}
                    {/* 고른 탭은 흰색, 나머지는 한 단계 물러선 회색이다.
                        예전에는 고른 탭이 라임이었다. 가운데 시작 버튼이
                        라임 단색이 되면서 같은 색이 한 줄에 둘이 되었고,
                        "지금 여기" 와 "달린다" 가 색으로는 갈리지 않았다. */}
                    <Icon
                        color={isActive ? core.white : darkTheme.ui06}
                        width={ICON_SIZE}
                        height={ICON_SIZE}
                    />
                </View>
                <Typography
                    variant="mini"
                    color={isActive ? "white" : "gray50"}
                >
                    {label}
                </Typography>
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    bar: {
        position: "absolute",
        left: screenGutter,
        right: screenGutter,
        height: floatingBarHeight,
        flexDirection: "row",
        gap: floatingGap,
    },
    pillShadow: {
        borderRadius: radius.full,
        boxShadow: floatingShadow,
    },
    // 남는 자리를 다 쓰는 알약. 옆에 버튼이 서면 그만큼 줄어든다.
    grow: {
        flex: 1,
    },
    pill: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        /**
         * 칸을 고르게 벌린다.
         *
         * 예전에는 칸마다 `flex: 1` 이라 셋이 알약 너비를 삼등분했고,
         * 글자가 짧은 탭일수록 좌우에 빈자리가 넓게 남아 메뉴끼리 멀었다.
         * 칸이 제 글자만큼만 차지하고 남는 자리를 고르게 나누면
         * 끝과 사이가 모두 같은 간격이 된다.
         */
        justifyContent: "space-evenly",
        borderRadius: radius.full,
        overflow: "hidden",
        backgroundColor: floatingGlassSurface,
        borderWidth: 1,
        borderColor: floatingRim,
    },
    // 좌우로 나뉜 탭 묶음. 남는 자리를 똑같이 나눠 가져 가운데 칸이 한가운데에 선다
    tabGroup: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-evenly",
        height: "100%",
    },
    startSlot: {
        width: START_SLOT,
    },
    /**
     * 시작 버튼이 앉는 자리.
     *
     * 알약 안쪽 한가운데다. 위아래로 남는 8 씩이 버튼을 알약에 담긴 것으로
     * 보이게 한다. 한때 알약 위로 솟게 두었는데, 솟은 몫이 탭 바 밖으로
     * 나가 그 자리를 아무도 셈하지 않았고 가운데 72 폭에서 아래 내용이
     * 버튼 뒤로 들어갔다.
     */
    startAction: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: (floatingBarHeight - floatingStart.height) / 2,
        alignItems: "center",
    },
    tab: {
        // 칸은 제 아이콘과 글자만큼만 차지한다
        paddingHorizontal: spacing[8],
        height: "100%",
        justifyContent: "center",
        alignItems: "center",
    },
    tabContent: {
        alignItems: "center",
        gap: ICON_LABEL_GAP,
    },
    iconSlot: {
        width: ICON_SIZE,
        height: ICON_SIZE,
        alignItems: "center",
        justifyContent: "center",
    },
    // 아이콘 칸(24)보다 커서 사방으로 같은 만큼 넘친다
    spotlight: {
        position: "absolute",
        left: (ICON_SIZE - SPOTLIGHT_SIZE) / 2,
        top: (ICON_SIZE - SPOTLIGHT_SIZE) / 2,
    },
});
