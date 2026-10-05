import { StyleSheet, Text, TextProps } from "react-native";
import { darkTheme } from "@/src/design-system/themes/dark";
import { core } from "@/src/design-system/tokens/colors";

export type TypographyVariant =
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
