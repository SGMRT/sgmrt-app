// Ghost Runner Design System - 카드 가장자리의 빛
//
// 1px 테두리를 한 색으로 두면 카드가 종이에 그린 네모가 된다. 왼쪽 위를
// 밝게 하고 오른쪽 아래로 가며 사라지게 하면, 그 선이 테두리가 아니라
// 빛이 닿은 자리가 되어 카드에 두께와 재질이 생긴다.

import { useId, useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import Svg, {
    Defs,
    LinearGradient,
    Rect,
    Stop,
} from "react-native-svg";
import { cardGlassEdge } from "../tokens/gradient";

interface GlassEdgeProps {
    /** 감싸는 상자의 모서리. 선이 그 곡선을 따라 돈다. */
    radius: number;
}

/**
 * 테두리만 그리는 겹.
 *
 * 한때 면을 그라디언트로 덮고 1 안쪽을 카드 색으로 다시 칠해 선만 남겼다.
 * 간단했지만 **다시 칠하는 그 겹이 아래에 있던 것을 지웠다.** 실제로
 * 러닝 결과 첫 카드에서는 시간대의 빛이 통째로 덮여, 그 카드에는 이
 * 효과를 쓸 수 없었다.
 *
 * SVG 는 선만 그릴 수 있다. 면을 건드리지 않으므로 뒤에 무엇이 깔려
 * 있든 그 위에 선만 얹힌다. 시간대의 빛도, 지도 그림도 그대로 비친다.
 *
 * 선은 상자 안쪽으로 0.5 들어와 그려진다. 선의 가운데가 경로를 따르므로,
 * 경로를 가장자리에 두면 바깥 절반이 상자 밖으로 나가 잘린다.
 */
export function GlassEdge({ radius }: GlassEdgeProps) {
    const [size, setSize] = useState({ width: 0, height: 0 });
    const onLayout = (e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        setSize({ width, height });
    };

    /**
     * 그라디언트 이름이 겹치지 않게 한다.
     *
     * SVG 의 id 는 한 화면 안에서 하나여야 한다. 고정된 이름을 쓰면
     * 카드가 여럿일 때 뒤에 그려진 것이 앞의 것을 덮어쓴다.
     */
    const gradientId = `glassEdge-${useId()}`;

    return (
        <View
            style={StyleSheet.absoluteFill}
            onLayout={onLayout}
            pointerEvents="none"
        >
            {size.width > 0 && (
                <Svg width={size.width} height={size.height}>
                    <Defs>
                        <LinearGradient
                            id={gradientId}
                            x1="0"
                            y1="0"
                            x2="1"
                            y2="1"
                        >
                            {cardGlassEdge.stops.map((s) => (
                                <Stop
                                    key={s.offset}
                                    offset={s.offset}
                                    stopColor={cardGlassEdge.color}
                                    stopOpacity={s.opacity}
                                />
                            ))}
                        </LinearGradient>
                    </Defs>
                    <Rect
                        x={0.5}
                        y={0.5}
                        width={size.width - 1}
                        height={size.height - 1}
                        rx={Math.max(0, radius - 0.5)}
                        ry={Math.max(0, radius - 0.5)}
                        fill="none"
                        stroke={`url(#${gradientId})`}
                        strokeWidth={1}
                    />
                </Svg>
            )}
        </View>
    );
}
