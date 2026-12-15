import {
    FlexAlignType,
    StyleProp,
    StyleSheet,
    View,
    ViewStyle,
} from "react-native";
import { spacing } from "@/src/design-system/tokens/spacing";
import { Typography, TypographyColor, TypographyVariant } from "./Typography";

export interface TextWithUnitProps {
    value: string | number;
    unit?: string;
    description?: string;
    align?: FlexAlignType;
    color?: TypographyColor;
    unitColor?: TypographyColor;
    variant?: TypographyVariant;
    unitVariant?: TypographyVariant;
    style?: StyleProp<ViewStyle>;
    descriptionColor?: TypographyColor;
    descriptionVariant?: TypographyVariant;
}

export default function TextWithUnit({
    value,
    unit,
    description,
    align = "center",
    color = "gray40",
    variant = "subhead1",
    unitVariant,
    style,
    descriptionColor = "gray40",
    descriptionVariant = "body2",
}: TextWithUnitProps) {
    return (
        <View style={[styles.container, style, { alignItems: align }]}>
            <View style={styles.valueContainer}>
                <Typography
                    variant={variant}
                    color={color}
                    style={{
                        overflow: "visible",
                    }}
                >
                    {value}
                </Typography>
                {unit && (
                    <Typography
                        variant={unitVariant ? unitVariant : variant}
                        color={color}
                    >
                        {unit}
                    </Typography>
                )}
            </View>
            {description && (
                <Typography
                    variant={descriptionVariant}
                    color={descriptionColor}
                    style={{
                        textAlign: "center",
                    }}
                >
                    {description}
                </Typography>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: "column",
    },
    /**
     * 값과 단위는 밑선을 맞추고 사이를 띄운다.
     *
     * 아래를 맞추면(flex-end) 두 글자의 상자 바닥이 맞을 뿐이라,
     * 크기가 다른 단위는 상자 안에서 떠 숫자보다 높이 앉는다.
     * 밑선을 맞춰야 "42" 와 "kcal" 이 한 줄 위에 선다.
     *
     * 사이는 2 다. 붙여 두면 "42kcal" 이 한 낱말로 읽히고,
     * 한 칸(4)을 주면 단위가 다음 수치의 것인지 헷갈린다.
     * 떼되 떨어지지 않을 만큼이 2 다.
     */
    valueContainer: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: spacing[2],
        overflow: "visible",
    },
});
