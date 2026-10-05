import { FilterIcon } from "@/assets/svgs/svgs";
import { cloneElement, ReactElement } from "react";
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { SvgProps } from "react-native-svg";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { darkTheme } from "@/src/design-system/themes/dark";
import {
    Typography,
    TypographyColor,
    TypographyVariant,
    typographyColors,
} from "../display/Typography";

/**
 * 칩 안 아이콘의 크기.
 *
 * 이 아이콘 묶음이 그려진 캔버스 크기다. 이 값으로 그리면 선 굵기가
 * 원본 그대로 1.5 가 되어, body2(Regular) 글자의 획 굵기와 맞는다.
 * 호출부가 크기를 적지 않게 여기서 한 번만 정한다.
 */
const ICON_SIZE = { width: 19, height: 18 } as const;

/**
 * 칩 글자의 크기와 색.
 *
 * 기본값이 caption1(12)·gray40 이었는데 필터 줄은 늘 body2(16)·gray20 을
 * 넘겨 쓰고 있었다. 그래서 값을 넘기지 않은 지도 시트의 칩만 혼자
 * 글자가 작고 어두웠다. 늘 쓰이던 쪽을 기본값으로 올려,
 * 아무것도 넘기지 않아도 같은 칩이 나오게 한다.
 */
const CHIP_VARIANT: TypographyVariant = "body2";
const CHIP_COLOR: TypographyColor = "gray20";

interface FilterButtonProps {
    onPress: () => void;
    variant?: TypographyVariant;
    color?: TypographyColor;
    style?: StyleProp<ViewStyle>;
    title?: string;
}

export const FilterButton = ({
    onPress,
    variant = CHIP_VARIANT,
    color = CHIP_COLOR,
    style,
    title,
}: FilterButtonProps) => {
    return (
        <ButtonWithIcon
            icon={<FilterIcon />}
            title={title ?? "필터"}
            onPress={onPress}
            variant={variant}
            color={color}
            style={style}
        />
    );
};

interface ButtonWithIconProps {
    icon?: React.ReactNode;
    title: string;
    onPress: () => void;
    variant?: TypographyVariant;
    color?: TypographyColor;
    style?: StyleProp<ViewStyle>;
}

export const ButtonWithIcon = ({
    icon,
    title,
    onPress,
    variant = CHIP_VARIANT,
    color = CHIP_COLOR,
    style,
}: ButtonWithIconProps) => {
    return (
        // 누르는 동안 면이 한 단계 밝아진다. 버튼과 같은 규칙이다.
        //
        // TouchableOpacity 의 투명도 감소는 어두운 배경 위에서
        // 면을 배경 쪽으로 끌어내려 오히려 어두워 보인다.
        // 눌린 자리는 밝아져야 손가락 아래에서도 읽힌다.
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.container,
                pressed ? styles.pressed : null,
                style,
            ]}
        >
            {/* 아이콘은 Text 가 아니라 글자색을 물려받지 못한다.
                호출부가 저마다 색을 골라 넘기면 같은 줄의 칩끼리 달라지므로,
                여기서 라벨과 같은 색을 입힌다. */}
            {icon ? (
                <View style={{ opacity: 1 }}>
                    {cloneElement(icon as ReactElement<SvgProps>, {
                        color: typographyColors[color],
                        width: ICON_SIZE.width,
                        height: ICON_SIZE.height,
                    })}
                </View>
            ) : null}
            <Typography variant={variant} color={color}>
                {title}
            </Typography>
        </Pressable>
    );
};

const styles = StyleSheet.create({
    // 배경 위에 직접 놓이는 면이라 1뎁스를 따른다.
    // 면은 ui01, 모서리는 12 다.
    // 테두리로 두면 화면에 라인 요소가 늘어나고,
    // 같은 높이의 채워진 면보다 커 보인다.
    container: {
        padding: spacing[12],
        // 왼쪽에만 아이콘이 있어 사방을 같게 두면 오른쪽이 좁아 보인다.
        // 아이콘은 제 그림 안에 여백을 갖는데 글자는 끝이 딱 떨어지기 때문이다.
        // 눈에 같아 보이도록 오른쪽만 2 더 준다.
        // 스케일 밖 값이지만 시각 보정은 스케일이 아니라 눈이 정한다.
        paddingRight: spacing[12] + 2,
        borderRadius: radius.base,
        backgroundColor: darkTheme.ui01,
        gap: spacing[4],
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
    },
    pressed: {
        backgroundColor: darkTheme.ui01Pressed,
    },
});
