// Ghost Runner Design System - 화면 위쪽에 고이는 빛
//
// 카드에 얹는 `BloomSurface` 와 하는 일은 같지만 사는 자리가 다르다.
// 저쪽은 카드 한 장의 재질이고, 이쪽은 화면 자체의 바닥이다.
//
// 스크롤과 함께 움직이지 않는다. 내용은 그 위를 지나가고 빛은 제자리에
// 머문다. 빛이 따라 움직이면 그것이 화면의 바닥이 아니라 맨 위 카드에
// 딸린 것으로 읽히고, 스크롤을 내리면 색이 사라져 그 화면이 무엇에
// 대한 것이었는지도 함께 사라진다.

import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

/**
 * 빛이 차지하는 높이.
 *
 * 화면 위에서 아래로 이만큼 내려오며 사라진다. 360 은 첫 카드 한 장이
 * 그 안에 들어오는 높이다. 더 짧으면 머리글 뒤에서 끊겨 띠처럼 보이고,
 * 더 길면 화면 절반이 물들어 바닥이 아니라 배경 그림이 된다.
 */
const HEIGHT = 360;

interface PageBloomProps {
    color: string;
    /** 중심의 진하기. */
    peak?: number;
}

/**
 * 화면 위쪽 바닥에 고이는 빛.
 *
 * 가로로 넓고 세로로 얕은 타원이다. 정원으로 두면 가운데만 밝고 좌우가
 * 비어, 빛이 아니라 화면에 뚫린 구멍으로 보인다. 중심을 화면 위 끝(y = 0)에
 * 두어 위에서 들어온 빛이 아래로 번지는 모양이 된다.
 */
export function PageBloom({ color, peak = 0.22 }: PageBloomProps) {
    /** 한 화면에 여럿이 설 수 있으므로 이름이 겹치지 않게 한다. */
    const gradientId = `pageBloom-${useId()}`;

    return (
        <View style={styles.container} pointerEvents="none">
            <Svg style={StyleSheet.absoluteFill}>
                <Defs>
                    <RadialGradient
                        id={gradientId}
                        cx="0.5"
                        cy="0"
                        rx="0.85"
                        ry="1"
                    >
                        <Stop offset={0} stopColor={color} stopOpacity={peak} />
                        <Stop
                            offset={0.45}
                            stopColor={color}
                            stopOpacity={peak * 0.38}
                        />
                        <Stop offset={1} stopColor={color} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Rect
                    x="0"
                    y="0"
                    width="100%"
                    height="100%"
                    fill={`url(#${gradientId})`}
                />
            </Svg>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: HEIGHT,
    },
});
