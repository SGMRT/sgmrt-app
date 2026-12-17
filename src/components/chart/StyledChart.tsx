import { ChevronIcon } from "@/assets/svgs/svgs";
import { Circle, useFont } from "@shopify/react-native-skia";
import { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import Animated, {
    SharedValue,
    runOnJS,
    useAnimatedStyle,
    useDerivedValue,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { CartesianChart, Line, useChartPressState } from "victory-native";
import { Typography } from "@/src/components/ui";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";

interface StyledChartProps {
    label: string;
    data: any[];
    xKey: string;
    yKeys: string[];
    /**
     * 차트가 카드에 혼자 담겨 있다.
     *
     * 이름표와 제 면을 둘 다 내려놓는다. 둘은 늘 같이 간다 — 카드가
     * 이름을 말하고 있으면 이름표는 같은 말이 두 번 적히는 것이고,
     * 카드가 이미 면을 가지고 있으면 차트의 면은 카드 안의 카드가 된다.
     *
     * 끄지 않는 자리는 차트가 카드의 한 부분일 때다. 코스 상세의
     * "코스 정보" 카드에는 수치와 고도 차트가 함께 들어 있어, 거기서는
     * 이름표가 무엇을 그린 그림인지 밝히고 면이 그 그림의 경계를 말한다.
     */
    bare?: boolean;
    showToolTip?: boolean;
    invertYAxis?: boolean;
    expandable?: boolean;
    onPointChange?: (payload: {
        index: number;
        xValue: number;
        yValue: number;
        isActive: boolean;
        xPos: number;
        yPos: number;
    }) => void;
    onExpand?: () => void;
}

const StyledChart = ({
    label,
    data,
    xKey,
    yKeys,
    bare = false,
    showToolTip = false,
    invertYAxis = false,
    expandable = false,
    onPointChange,
    onExpand,
}: StyledChartProps) => {
    const font = useFont(
        require("@/assets/fonts/SpoqaHanSansNeo-Regular.ttf"),
        12
    );

    const chartHeight = useSharedValue(70);
    const [isExpanded, setIsExpanded] = useState(false);

    const handleExpand = () => {
        const targetHeight = !isExpanded ? 120 : 70;
        chartHeight.value = withTiming(targetHeight, { duration: 300 });
        setIsExpanded(!isExpanded);
        if (onExpand) {
            onExpand();
        }
    };

    const animatedChartContainerStyle = useAnimatedStyle(() => {
        return {
            height: chartHeight.value,
        };
    });

    const { state, isActive } = useChartPressState({
        x: 0,
        y: { [yKeys[0]]: 0 },
    });

    const primaryYKey = yKeys[0];

    useDerivedValue(() => {
        if (!onPointChange) return;
        const payload = {
            index: state.matchedIndex.value,
            xValue: (state.x.value as SharedValue<number>).value,
            yValue: state.y[primaryYKey].value.value,
            isActive: state.isActive.value,
            xPos: state.x.position.value,
            yPos: state.y[primaryYKey].position.value,
        };
        runOnJS(onPointChange)(payload);
    });

    return (
        <View>
            {!bare && (
                <View style={styles.labelTab}>
                    <Typography variant="body3" color="gray20">
                        {label}
                    </Typography>
                </View>
            )}
            <View style={bare ? undefined : styles.container}>
                <Animated.View style={animatedChartContainerStyle}>
                    <CartesianChart
                        chartPressState={showToolTip ? state : undefined}
                        data={data}
                        xKey={xKey}
                        yKeys={yKeys}
                        domain={{
                            y:
                                invertYAxis && data.length > 0
                                    ? [
                                          data.reduce(
                                              (max, item) =>
                                                  Math.max(max, item[yKeys[0]]),
                                              -Infinity
                                          ) * 1.05,
                                          data.reduce(
                                              (min, item) =>
                                                  Math.min(min, item[yKeys[0]]),
                                              Infinity
                                          ) * 0.95,
                                      ]
                                    : undefined,
                        }}
                        xAxis={{
                            font: font,
                            formatXLabel: (label) => {
                                return `${label / 1000}`;
                            },
                            axisSide: "top",
                            labelColor: darkTheme.ui04,
                            enableRescaling: true,
                            lineWidth: 0.5,
                            lineColor: darkTheme.ui04,
                            labelOffset: 10,
                        }}
                        yAxis={[
                            {
                                lineWidth: 0,
                                lineColor: "transparent",
                            },
                        ]}
                        frame={{
                            lineColor: "transparent",
                            lineWidth: 0,
                        }}
                        domainPadding={{
                            right: 0,
                        }}
                        padding={{
                            top: 15,
                        }}
                    >
                        {({ points }) => (
                            <>
                                <Line
                                    points={points[yKeys[0]]}
                                    strokeWidth={1}
                                    color={
                                        isActive
                                            ? darkTheme.ui09
                                            : darkTheme.primary
                                    }
                                    curveType="basis"
                                />
                                {isActive && (
                                    <ToolTip
                                        x={state.x.position}
                                        y={state.y[yKeys[0]].position}
                                    />
                                )}
                            </>
                        )}
                    </CartesianChart>
                </Animated.View>
                {expandable && (
                    <TouchableOpacity
                        style={[
                            styles.chevronContainer,
                            {
                                transform: [
                                    { rotate: isExpanded ? "-90deg" : "90deg" },
                                ],
                            },
                        ]}
                        onPress={handleExpand}
                    >
                        <ChevronIcon color={darkTheme.ui04} />
                    </TouchableOpacity>
                )}
            </View>
        </View>
    );
};

function ToolTip({ x, y }: { x: SharedValue<number>; y: SharedValue<number> }) {
    return <Circle cx={x} cy={y} r={4} color={darkTheme.primary} />;
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: darkTheme.uiUp,
        borderRadius: radius.md,
        padding: spacing[8],
        gap: spacing[8],
    },
    chevronContainer: {
        width: 20,
        height: 20,
        alignSelf: "center",
    },
    // 접힌 차트와 같은 높이라 값이 생겼을 때 카드가 덜컥 늘어나지 않는다
    emptyContainer: {
        height: 70,
        justifyContent: "center",
        alignItems: "center",
    },
    /**
     * 차트가 무엇을 그리고 있는지 적어 두는 이름표.
     *
     * 아래 모서리를 깎지 않아 차트 판 위쪽에 붙는 서랍 손잡이 모양이 된다.
     * 붙어 있으니 판과 같은 면이어야 한다. 예전에는 ui02 라 판보다 22 나 밝아
     * 카드 안에서 이름표가 차트보다 먼저 눈에 들어왔다.
     *
     * 이름은 tooltipContainer 였는데 툴팁이 아니다. 뜻에 맞게 고친다.
     * 같이 있던 tooltip 스타일은 어디에서도 쓰이지 않아 지운다.
     */
    labelTab: {
        height: 24,
        alignItems: "center",
        justifyContent: "flex-end",
        alignSelf: "flex-start",
        backgroundColor: darkTheme.uiUp,
        borderTopLeftRadius: radius.sm,
        borderTopRightRadius: radius.sm,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        paddingHorizontal: 12,
        marginLeft: spacing[8],
    },
});

/**
 * 그릴 값이 없을 때 차트 자리에 놓이는 안내.
 *
 * 자리를 통째로 비우면 원래 없는 기능인지 내 기록만 없는 것인지 알 수 없다.
 * 차트가 있던 자리를 그대로 두고 왜 비었는지 적는다.
 *
 * 이름표와 판은 차트와 같은 것을 쓴다. 값이 있을 때와 없을 때
 * 카드의 면과 모서리가 달라지지 않아야 같은 자리로 읽힌다.
 */
/**
 * 그릴 값이 없을 때 그래프 자리에 적는 까닭.
 *
 * 이름표는 더 이상 여기서 달지 않는다. 그래프가 카드(`ChartCard`) 안으로
 * 들어가면서 이름은 카드의 제목이 됐고, 여기 남는 것은 "왜 비었는가" 한
 * 줄뿐이다. 자리를 비워 두기만 하면 고장 난 것으로 읽힌다.
 */
export function ChartEmptyMessage({
    message,
    label,
}: {
    message: string;
    /**
     * 꼬리표. 카드 안에 그래프 말고 다른 것도 들어 있을 때만 단다.
     *
     * 그래프 하나만 담는 카드(`ChartCard`)에서는 카드의 제목이 이미 그
     * 이름을 말하고 있어, 꼬리표를 또 달면 같은 말이 두 번 적힌다.
     * 코스 상세의 "코스 정보" 카드처럼 여러 가지가 한 카드에 들어 있는
     * 자리에서는 이 그래프가 무엇인지 따로 밝혀야 한다.
     */
    label?: string;
}) {
    return (
        <View>
            {label ? (
                <View style={styles.labelTab}>
                    <Typography variant="body3" color="gray20">
                        {label}
                    </Typography>
                </View>
            ) : null}
            <View
                style={[
                    label ? styles.container : undefined,
                    styles.emptyContainer,
                ]}
            >
                <Typography variant="body3" color="gray40">
                    {message}
                </Typography>
            </View>
        </View>
    );
}

export default StyledChart;
