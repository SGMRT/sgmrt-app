import { StyleSheet, View } from "react-native";
import { sectionPadding } from "@/src/design-system/tokens/layout";
import { spacing } from "@/src/design-system/tokens/spacing";
import TextWithUnit from "./TextWithUnit";
import { TypographyColor, TypographyVariant } from "./Typography";
import type { Stat } from "./StatRow";

/**
 * 수치를 여러 줄에 걸쳐 격자로 늘어놓는다.
 *
 * StatRow 는 한 줄에 다 넣고 사이를 선으로 가른다. 서너 개까지는 읽히지만
 * 그보다 많아지면 한 칸이 글자보다 좁아져 값이 줄바꿈되거나 잘린다.
 * 결과 화면처럼 예닐곱 개를 한꺼번에 보여 주는 자리는 줄을 접어야 한다.
 *
 * 접고 나면 선을 두지 않는다. 가로로도 세로로도 갈라야 해서 선이 격자가 되고,
 * 그러면 수치보다 선이 먼저 눈에 들어온다. 줄 맞춤과 여백이 이미 칸을 가른다.
 */
const DEFAULT_COLUMNS = 3;

interface StatGridProps {
    stats: Stat[];
    /** 한 줄에 몇 칸을 둘지. 묶음이 둘이면 2 를 줘서 줄이 비지 않게 한다. */
    columns?: number;
    color?: TypographyColor;
    variant?: TypographyVariant;
    descriptionColor?: TypographyColor;
    descriptionVariant?: TypographyVariant;
}

export default function StatGrid({
    stats,
    columns = DEFAULT_COLUMNS,
    color = "white",
    variant = "statValue",
    descriptionColor = "gray40",
    descriptionVariant = "body2",
}: StatGridProps) {
    return (
        <View style={styles.grid}>
            {stats.map((stat) => (
                <View
                    key={`stat-${stat.description ?? stat.value}`}
                    style={[styles.cell, { width: `${100 / columns}%` }]}
                >
                    <TextWithUnit
                        value={stat.value}
                        unit={stat.unit}
                        align="flex-start"
                        description={stat.description}
                        variant={variant}
                        unitVariant="statUnit"
                        color={color}
                        descriptionColor={descriptionColor}
                        descriptionVariant={descriptionVariant}
                    />
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: {
        flexDirection: "row",
        flexWrap: "wrap",
        // 줄 사이만 띄운다. 칸 사이는 columnGap 으로 두면 안 된다.
        // 칸이 정확히 1/3 인데 거기에 간격까지 더해지면 한 줄이 100% 를 넘겨
        // 세 칸째가 다음 줄로 떨어진다.
        rowGap: sectionPadding,
    },
    // 칸 너비는 칸 수가 정한다. 칸 사이 간격은 칸 안쪽에서 낸다.
    cell: {
        paddingRight: spacing[8],
    },
});
