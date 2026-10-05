import { StyleSheet, Text, TextProps } from "react-native";
import { darkTheme } from "@/src/design-system/themes/dark";
import { core } from "@/src/design-system/tokens/colors";

export type TypographyVariant =
    | "hero"
    | "statValue"
    | "statUnit"
    | "display1"
    | "display2"
    | "headline"
    | "sectionhead"
    | "subhead1"
    | "subhead2"
    | "subhead3"
    | "body1"
    | "body2"
    | "body3"
    | "caption1"
    | "share_big_title"
    | "share_big_title_sub"
    | "share_big_stats"
    | "share_subhead"
    | "share_headline"
    | "share_stat"
    | "share_stat_unit"
    | "share_stat_description"
    | "share_logo_stat_description"
    | "share_stat_description_medium"
    | "mini"
    | "mini2"
    | "advertiser";

export type TypographyColor =
    | "black"
    | "gray80"
    | "gray60"
    | "gray40"
    | "gray20"
    | "white"
    | "primary"
    | "red";

/**
 * 글자색 이름을 실제 색으로 바꾼 표.
 *
 * 글자 옆에 서는 아이콘은 글자와 같은 색이어야 한 덩어리로 읽힌다.
 * 아이콘은 Text 가 아니라 스타일을 물려받지 못하므로,
 * 같은 이름으로 같은 색을 꺼내 쓸 수 있게 내보낸다.
 */
export const typographyColors: Record<TypographyColor, string> = {
    black: darkTheme.uiBackground,
    gray80: darkTheme.ui02,
    gray60: darkTheme.ui04,
    gray40: darkTheme.ui07,
    gray20: darkTheme.ui09,
    white: core.white,
    primary: darkTheme.primary,
    red: darkTheme.secondary,
};

export function Typography({
    children,
    style,
    variant = "body1",
    color = "black",
    ...props
}: TextProps & { variant?: TypographyVariant; color?: TypographyColor }) {
    const variantStyle = typographyStyles[variant];
    const colorStyle = typographyStyles[color];
    return (
        <Text style={[variantStyle, colorStyle, style]} {...props}>
            {children}
        </Text>
    );
}

export const typographyStyles = StyleSheet.create({
    /**
     * 화면에서 가장 큰 숫자.
     *
     * 그 화면이 무엇에 대한 것인지를 한 값으로 말하는 자리다.
     * 결과 화면의 달린 거리, 달리는 중의 경과 시간이 여기 든다.
     *
     * 60 은 이미 네 곳(러닝 두 화면, 카운트다운, 코스 상세)에 손으로 적혀
     * 있었고 공유 이미지용 변형에만 이름이 있었다. 화면 안에서도 쓰도록 이름을 준다.
     * 줄 높이는 공유용(90)보다 좁다. 공유 이미지는 포스터라 여유를 두지만
     * 화면에서는 그만큼 뜨면 숫자가 혼자 떠 있는 것처럼 보인다.
     */
    hero: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 60,
        lineHeight: 72,
        letterSpacing: -0.82,
    },
    /**
     * 수치 한 칸의 값과 단위.
     *
     * 수치는 읽는 사람이 눈으로 훑는 것이라 제목보다 커야 한다.
     * subhead1(18 Medium)로 두면 바로 위 섹션 제목(20)보다 작아,
     * 정작 보러 온 숫자가 제목에 눌린다.
     *
     * 단위는 값보다 두 단계 작다. 같은 크기로 두면 "42" 와 "kcal" 이
     * 한 덩어리로 읽혀 숫자가 몇 자리인지 한눈에 들어오지 않는다.
     * 굵기도 내려 값만 도드라지게 한다.
     */
    statValue: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 26,
        lineHeight: 34,
        letterSpacing: -0.6,
    },
    /**
     * 단위는 제 크기에 맞는 줄 높이를 갖는다.
     *
     * 예전에는 값과 같은 34 였다. 값(26)보다 글자가 작은데 줄 높이가 같으니
     * 글자가 제 상자 한가운데에 떠, 밑선을 맞추려 해도 맞출 자리가 없었다.
     * 20 은 값의 비율(26/34)을 그대로 가져온 것이다. 이 상자는 값의 상자 안에
     * 들어오므로 줄 높이를 줄여도 수치가 차지하는 높이는 달라지지 않는다.
     */
    statUnit: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 15,
        lineHeight: 20,
        letterSpacing: -0.6,
    },
    display1: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 28,
        lineHeight: 42,
        letterSpacing: -0.6,
    },
    display2: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 24,
        lineHeight: 36,
        letterSpacing: -0.6,
    },
    headline: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 20,
        lineHeight: 30,
        letterSpacing: -0.6,
    },
    sectionhead: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 20,
        lineHeight: 30,
        letterSpacing: -0.6,
    },
    subhead1: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 18,
        lineHeight: 27,
        letterSpacing: -0.6,
    },
    subhead2: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 16,
        lineHeight: 24,
        letterSpacing: -0.6,
    },
    subhead3: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 14,
        lineHeight: 21,
        letterSpacing: -0.6,
    },
    body1: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 18,
        lineHeight: 27,
        letterSpacing: -0.6,
    },
    body2: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 16,
        lineHeight: 24,
        letterSpacing: -0.6,
    },
    body3: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 14,
        lineHeight: 21,
        letterSpacing: -0.6,
    },
    caption1: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 12,
        lineHeight: 18,
        letterSpacing: -0.6,
    },
    share_subhead: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 14.7,
        letterSpacing: -0.49,
        lineHeight: 22.05,
    },
    share_big_title: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 60,
        letterSpacing: -0.82,
        lineHeight: 90,
    },
    share_big_title_sub: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 24,
        lineHeight: 36,
        letterSpacing: -0.6,
    },
    share_big_stats: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 28,
        lineHeight: 42,
        letterSpacing: -0.6,
    },
    share_headline: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 36,
        letterSpacing: -0.82,
        lineHeight: 54,
    },
    share_stat: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 24,
        lineHeight: 36,
        letterSpacing: -0.46,
    },
    share_stat_unit: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 18,
        lineHeight: 27,
        letterSpacing: -0.46,
    },
    share_stat_description: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 12,
        lineHeight: 18,
        letterSpacing: -0.46,
    },
    mini: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 10,
        lineHeight: 15,
        letterSpacing: -0.6,
    },
    mini2: {
        fontFamily: "SpoqaHanSansNeo-Regular",
        fontSize: 8,
        lineHeight: 12,
        letterSpacing: -0.6,
    },
    advertiser: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 12,
        lineHeight: 18,
        letterSpacing: -0.6,
    },
    share_logo_stat_description: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 12,
        lineHeight: 18,
        letterSpacing: -0.46,
    },
    share_stat_description_medium: {
        fontFamily: "SpoqaHanSansNeo-Medium",
        fontSize: 12,
        lineHeight: 18,
        letterSpacing: -0.46,
    },
    // 밝은 면(Primary 또는 밝은 회색) 위에 얹히는 글자.
    // 디자인 시스템 Button 이 Primary 면 위 글자에 쓰는 값과 같다.
    black: {
        color: darkTheme.uiBackground,
    },
    gray80: {
        color: darkTheme.ui02,
    },
    gray60: {
        color: darkTheme.ui04,
    },
    gray40: {
        color: darkTheme.ui07,
    },
    gray20: {
        color: darkTheme.ui09,
    },
    white: {
        color: core.white,
    },
    primary: {
        color: darkTheme.primary,
    },
    red: {
        color: darkTheme.secondary,
    },
});
