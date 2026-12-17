// Ghost Runner Design System - Button
//
// 피그마 "Atom > 버튼" 정의를 옮긴 컴포넌트다.
//
// Size    : small(40) / medium(48) / large(56)
// Theme   : ui01 / ui01P / ui02 / ui02P / ui03 / primary / primaryO / secondary
//
// 버튼은 모두 면으로 짓는다. 테두리만 있는 라인 버튼은 쓰지 않는다.
// 위계는 면의 밝기가 나타낸다. 주 행동은 Primary, 보조 행동은 회색 면이다.
// 고른 상태(selected)도 면으로 나타낸다.
//
// 고름 표시에 Primary 를 쓰지 않는다. Primary 는 주된 행동 몫이라,
// 보조 영역에서 같이 쓰면 화면에 강조가 둘이 되어 서로 힘을 깎는다.
// 대신 밝은 회색 테두리를 쓰고, 고르지 않은 쪽은 글자를 한 단계 낮춰 대비를 만든다.
//
// 크기와 폭은 버튼이 무엇에 매달린 행동인지로 정한다.
//   large(56)  화면의 주된 행동, 또는 입력과 같은 위계의 선택지 — 폭을 채운다
//   medium(48) 특정 요소에 딸린 보조 행동 — 내용 크기만 차지한다
//   small(40)  목록이나 카드 안의 작은 조작
//
// 가장 작은 small 도 기록 필터 줄의 칩(48)에 견줄 만해야 한다.
// 한 줄에 놓인 조작이 칩보다 작으면 그 줄에서 가장 중요한 행동이
// 가장 작아 보인다. 실제로 삭제하기가 그랬다.
// 예를 들어 프로필 사진 등록은 아바타에 딸린 행동이라 medium 이고,
// 주 행동이 아니라 폭을 채우지 않으며, 보조라서 line 이다. 셋 다 같은 이유에서 나온다.
//
// 누를 때 0.96 으로 줄어든다. 버튼은 자주 눌리는 요소라 120ms 로 짧게 잡았고,
// 크기 변화만으로는 상태를 알 수 없으므로 색도 함께 바뀐다.

import { ReactNode, useEffect } from "react";
import {
    Pressable,
    StyleProp,
    StyleSheet,
    Text,
    TextStyle,
    ViewStyle,
} from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { darkTheme } from "../../themes/dark";
import { RunSurface } from "../RunSurface";
import { brand } from "../../tokens/colors";
import {
    runGradientGlow,
    runGradientPressTint,
} from "../../tokens/gradient";
import { duration, easing, pressScale } from "../../tokens/motion";
import { radius } from "../../tokens/radius";
import { spacing } from "../../tokens/spacing";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type ButtonSize = "small" | "medium" | "large";
export type ButtonTheme =
    | "ui01"
    | "ui01P"
    | "ui02"
    | "ui02P"
    | "ui03"
    | "primary"
    | "primaryO"
    | "secondary"
    | "kakao"
    /**
     * 러닝을 시작하는 버튼.
     *
     * 면이 한 색이 아니라 흐른다. 사다리 밖이라 아무 데나 쓰면 안 되고,
     * "지금부터 달린다" 를 뜻하는 자리에만 둔다. 까닭은 tokens/gradient 에 적었다.
     */
    | "run";

/**
 * 크기별 치수. 높이와 모서리는 피그마 실측값이다.
 * 간격과 모서리는 4px 단위 규칙을 따르므로 계산하지 않고 토큰에서 직접 고른다.
 */
export const SIZE: Record<
    ButtonSize,
    {
        height: number;
        radius: number;
        fontSize: number;
        gap: number;
        paddingHorizontal: number;
    }
> = {
    // 크기 사다리를 한 단계씩 올렸다.
    //
    // 기록 필터 줄의 칩이 48 이다. 그 줄에 놓인 버튼이 32 라 한 줄에서
    // 16 이나 어긋났고, 줄에서 가장 중요한 행동이 가장 작았다.
    // 앱에서 가장 작은 조작이 필터 칩보다 작지 않도록 사다리를 올린다.
    //
    // 높이만 올리면 글자에 비해 상자가 길어져 이번에는 위아래가 뜬다.
    // 글자와 좌우 여백도 같이 올려 비율을 지킨다.
    // 테두리에서 글자까지의 여유를 좌우 대 위아래로 보면 1.24~1.30 이다.
    //
    // 피그마 보드의 24·40 과 달라졌다. 반영해야 한다.
    small: {
        height: 40,
        radius: radius.base,
        fontSize: 14,
        gap: spacing[6],
        paddingHorizontal: spacing[16],
    },
    // 딸린 보조 행동이자, 둘 중 하나를 고르는 선택지다.
    //
    // 예전에는 select 라는 이름이 따로 있었다. 주 행동(56)과 같은 높이면
    // 무엇이 주된 행동인지 흐려진다는 이유로 48 을 둔 것이었는데,
    // 사다리를 올리면서 medium 이 48 이 되어 치수가 완전히 겹쳤다.
    // 이름만 둘이고 값은 하나인 상태는 언젠가 갈라진다. 하나로 합친다.
    //
    // 선택지인지 여부는 크기가 아니라 selected 속성이 나타낸다.
    medium: {
        height: 48,
        radius: radius.base,
        fontSize: 16,
        gap: spacing[8],
        paddingHorizontal: spacing[20],
    },
    large: {
        height: 56,
        radius: radius.base,
        fontSize: 16,
        gap: spacing[8],
        paddingHorizontal: spacing[24],
    },
};

/**
 * 테마별 배경과 글자색.
 *
 * onLight 는 밝은 면 위에 어두운 글자가 오는 조합이다.
 * 이 경우 같은 굵기라도 글자가 가늘어 보인다. 배경 빛이 획을 파고들기 때문이고,
 * 어두운 면 위 밝은 글자가 두꺼워 보이는 것과 짝을 이루는 현상이다.
 * 눈에 같은 무게로 보이도록 굵기를 한 단계 올린다.
 */
// 누른 카카오 면. 밝은 면은 primary 와 같이 한 단계 밝아진다.
// ghostLime 50 -> 40 이 벌어진 만큼을 그대로 옮겼다.
const KAKAO_PRESSED = "#FFF05C";

const THEME: Record<
    ButtonTheme,
    { bg: string; pressedBg: string; fg: string; onLight?: boolean }
> = {
    ui01: {
        bg: darkTheme.ui01,
        pressedBg: darkTheme.ui01Pressed,
        fg: darkTheme.ui10,
    },
    ui01P: {
        bg: darkTheme.ui01,
        pressedBg: darkTheme.ui01Pressed,
        fg: darkTheme.primary,
    },
    ui02: {
        bg: darkTheme.ui02,
        pressedBg: darkTheme.ui02Pressed,
        fg: darkTheme.ui10,
    },
    // 선택된 상태. 배경이 한 단계 올라가서 고르지 않은 것과 면으로 구분된다
    ui02P: {
        bg: darkTheme.ui02,
        pressedBg: darkTheme.ui02Pressed,
        fg: darkTheme.primary,
    },
    ui03: {
        bg: darkTheme.ui03,
        pressedBg: darkTheme.ui03Pressed,
        fg: darkTheme.ui10,
    },
    primary: {
        bg: darkTheme.primary,
        pressedBg: darkTheme.primaryPressed,
        fg: darkTheme.uiBackground,
        onLight: true,
    },
    primaryO: {
        bg: darkTheme.primaryB,
        pressedBg: darkTheme.primaryBPressed,
        fg: darkTheme.primary,
    },
    secondary: {
        bg: darkTheme.secondary,
        pressedBg: darkTheme.secondaryPressed,
        fg: darkTheme.ui10,
    },
    // 카카오 로그인 버튼 하나만 쓴다. 색은 카카오가 정해 둔 값이라 바꿀 수 없다.
    // 다른 자리에 이 테마를 쓰면 사다리 밖 색이 화면에 늘어난다.
    kakao: {
        bg: brand.kakao.bg,
        pressedBg: KAKAO_PRESSED,
        fg: brand.kakao.fg,
        onLight: true,
    },
    // 면은 RunSurface 가 그린다. 여기 색은 그 면이 깔리기 전 한 프레임과
    // 못 누르는 상태에서만 보인다. 글자색과 굵기 규칙은 primary 와 같다.
    run: {
        bg: "transparent",
        pressedBg: "transparent",
        fg: darkTheme.uiBackground,
        onLight: true,
    },
};

interface ButtonProps {
    title: string;
    onPress?: () => void;
    size?: ButtonSize;
    theme?: ButtonTheme;
    /**
     * 고른 상태. 테두리로 표시한다.
     * 값을 주면 이 버튼이 선택지 묶음의 하나로 취급되어,
     * 고르지 않았을 때 글자가 한 단계 어두워진다.
     */
    selected?: boolean;
    /** 글자 왼쪽 아이콘 */
    leading?: ReactNode;
    /** 글자 오른쪽 아이콘 */
    trailing?: ReactNode;
    /**
     * 누름을 막는다. 색은 바꾸지 않는다.
     * 투명도를 낮추면 면과 글자가 한꺼번에 흐려져
     * "못 누른다"가 아니라 "화면이 흐리다"로 읽힌다.
     * 못 누르는 상태는 부르는 쪽에서 theme 으로 나타낸다.
     */
    disabled?: boolean;
    /** 가로를 꽉 채운다 */
    block?: boolean;
    /** 누를 때 줄어드는 효과를 끈다 */
    static?: boolean;
    style?: StyleProp<ViewStyle>;
    textStyle?: StyleProp<TextStyle>;
}

// 선택지 묶음의 고름은 면 밝기로 나타낸다.
//
// 테두리로 나타내면 고른 쪽만 윤곽이 생겨, 크기가 같은데도 커 보인다.
// 양쪽에 테두리를 둘러 맞출 수는 있지만 이번에는 화면에 라인 버튼이 늘어난다.
// 면으로 두면 입력과 같은 언어가 되고 크기도 그대로 읽힌다.
const SELECTED_BG = darkTheme.ui10;
const SELECTED_FG = darkTheme.uiBackground;
// 밝은 면 위 어두운 글자는 한 단계 굵게 해야 같은 굵기로 읽힌다
const SELECTED_ON_LIGHT = true;
// 테두리를 가진 버튼의 높이는 깎지 않는다.
//
// 예전에는 2 를 깎았다. 밝은 선이 실루엣 맨 바깥에 얹히면 바깥으로 번져 보여
// 같은 높이의 채워진 면보다 커 보인다는 이유였고, 입력(56) 옆에 놓인
// large 를 두고 세운 판단이었다.
//
// 그런데 모든 크기에 똑같이 2 를 깎고 있었다. large 에서는 3.6% 지만
// 그때의 small(24)에서는 8.3% 였다. 24 짜리 칩이 22 가 되고, 테두리를 빼면
// 글자가 쓸 수 있는 자리는 20 만 남아 12 짜리 한글이 눌려 보였다.
// 같은 size 의 line 과 filled 가 높이도 달라져 한 줄에 나란히 두면 어긋났다.
//
// 번져 보이는 것은 1px 선 하나 몫이고, 테두리는 누를 수 있다는 뜻이라
// 보이는 것이 맞다. 상자를 줄여 상쇄하지 않는다.

export function Button({
    title,
    onPress,
    size = "large",
    theme = "ui01",
    selected,
    leading,
    trailing,
    disabled = false,
    block = false,
    static: noScale = false,
    style,
    textStyle,
}: ButtonProps) {
    const s = SIZE[size];
    const t = THEME[theme];

    // selected 를 넘겼다면 선택지 묶음의 하나다
    const inGroup = selected !== undefined;

    // 못 누르는 상태는 테마를 덮어쓴다.
    // 예전에는 부르는 쪽이 어두운 theme 을 골라 나타냈는데,
    // 화면마다 고르는 값이 달라 같은 비활성이 서로 다르게 보였다.
    //
    // 색은 위계에 따라 갈린다. large 는 주 행동이거나 입력과 같은 위계의
    // 선택지라 면이 넓다. 넓은 면은 같은 색이라도 더 어둡게 읽혀서,
    // 작은 조작과 같은 값을 쓰면 화면 아래에서 배경에 묻힌다.
    // 못 누른다는 것은 알리되 거기에 버튼이 있다는 사실까지 지우면 안 된다.
    const mainAction = size === "large";
    const disabledBg = mainAction
        ? darkTheme.uiDisabledUp
        : darkTheme.uiDisabled;
    const disabledFg = mainAction
        ? darkTheme.uiDisabledUpFg
        : darkTheme.uiDisabledFg;

    // 고르지 않은 쪽 글자를 비활성(ui05)과 같은 값으로 두면
    // 면까지 같은 #383838 이라 두 상태가 완전히 겹쳐 못 누르는 것처럼 보인다.
    // 한 단계 올려 "누를 수 있지만 지금 안 골랐다" 로 읽히게 한다.
    const textColor = disabled
        ? disabledFg
        : inGroup
          ? selected
              ? SELECTED_FG
              : darkTheme.ui07
          : t.fg;

    const backgroundColor = disabled
        ? disabledBg
        : selected
          ? SELECTED_BG
          : t.bg;

    // 누르는 동안의 면.
    //
    // 크기가 줄어드는 것만으로는 손가락에 가린 자리에서 보이지 않고,
    // 선택지처럼 여러 칸이 붙어 있으면 어느 칸을 눌렀는지도 알 수 없다.
    // 면이 한 단계 움직이면 그 자리가 눈에 남는다.
    //
    // 고른 쪽은 흰 면이라 위로 올라갈 자리가 없어 한 단계 내려온다.
    const pressedBackgroundColor = selected
        ? darkTheme.ui10Pressed
        : t.pressedBg;

    // 흐르는 면은 사다리 밖이라, 못 누르는 상태에서는 걷어내고
    // 다른 버튼과 같은 비활성 면으로 돌아간다. 못 누르는 주 행동이
    // 화면에서 가장 화려하면 무엇을 눌러야 하는지 잘못 알린다.
    const isRun = theme === "run" && !disabled;

    const reduceMotion = useReducedMotion();

    const scale = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    // 조건을 채워 버튼이 살아나는 순간은 폼에서 가장 중요한 신호다.
    // 색이 툭 바뀌면 그 순간을 놓치기 쉬워 전환으로 잇는다.
    // 움직임이 아니라 색이라 모션을 줄인 기기에서도 남기되 더 짧게 끝낸다.
    const bg = useSharedValue(backgroundColor);
    const fg = useSharedValue(textColor);

    useEffect(() => {
        const ms = reduceMotion ? duration.fast : duration.normal;
        bg.value = withTiming(backgroundColor, {
            duration: ms,
            easing: easing.out,
        });
        fg.value = withTiming(textColor, { duration: ms, easing: easing.out });
    }, [backgroundColor, textColor, reduceMotion, bg, fg]);

    const surfaceStyle = useAnimatedStyle(() => ({
        backgroundColor: bg.value,
    }));
    const labelColorStyle = useAnimatedStyle(() => ({ color: fg.value }));

    // 흐르는 면은 색을 한 단계 올릴 자리가 없다. 면 전체를 고르게 눌러 어둡게 한다.
    const pressTint = useSharedValue(0);
    const pressTintStyle = useAnimatedStyle(() => ({ opacity: pressTint.value }));

    const press = (to: number, down: boolean) => {
        if (disabled) return;
        if (!noScale) scale.value = withTiming(to, { duration: duration.fast });
        if (isRun) {
            pressTint.value = withTiming(down ? runGradientPressTint : 0, {
                duration: duration.press,
                easing: easing.out,
            });
        }
        // 색은 누름을 끈 버튼에서도 바뀐다.
        // 눌렸다는 사실은 크기가 아니라 상태로 알려야 한다.
        bg.value = withTiming(down ? pressedBackgroundColor : backgroundColor, {
            duration: duration.press,
            easing: easing.out,
        });
    };

    return (
        // 바깥에서 준 style 은 레이아웃(flex, margin 등)을 담으므로
        // Pressable 이 아니라 이 컨테이너에 얹어야 폭이 제대로 늘어난다
        <Animated.View
            style={[
                block ? styles.block : null,
                // 빛은 상자 바깥으로 번져야 하므로 자르지 않는 이 바깥 뷰가 맡는다.
                isRun ? { borderRadius: s.radius, boxShadow: runGradientGlow } : null,
                style,
                animatedStyle,
            ]}
        >
            <AnimatedPressable
                onPress={disabled ? undefined : onPress}
                onPressIn={() => press(pressScale.wide, true)}
                onPressOut={() => press(1, false)}
                disabled={disabled}
                style={[
                    styles.base,
                    {
                        height: s.height,
                        borderRadius: s.radius,
                        paddingHorizontal: s.paddingHorizontal,
                        gap: s.gap,
                    },
                    surfaceStyle,
                ]}
            >
                {isRun && (
                    <RunSurface
                        radius={s.radius}
                        pressTintStyle={pressTintStyle}
                    />
                )}
                {leading}
                <Animated.Text
                    style={[
                        styles.label,
                        {
                            fontSize: s.fontSize,
                            fontFamily:
                                t.onLight ||
                                (selected && SELECTED_ON_LIGHT)
                                    ? "SpoqaHanSansNeo-Bold"
                                    : "SpoqaHanSansNeo-Medium",
                        },
                        labelColorStyle,
                        textStyle,
                    ]}
                    numberOfLines={1}
                >
                    {title}
                </Animated.Text>
                {trailing}
            </AnimatedPressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    block: {
        alignSelf: "stretch",
    },
    base: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
    },
    label: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        // 세로 가운데 정렬이 어긋나지 않도록 줄높이를 글자 크기에 묶는다
        includeFontPadding: false,
    },
});
