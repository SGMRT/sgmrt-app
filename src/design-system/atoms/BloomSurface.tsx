// Ghost Runner Design System - 한쪽에 고이는 빛
//
// 면 위에 빛 한 겹과 반대쪽 그늘 한 겹을 얹어, 평평한 카드에 기울기를
// 만든다. 면 자체는 건드리지 않으므로 카드의 바탕색을 물으면 답은
// 여전히 하나다.
//
// 어느 색으로 고일지는 부르는 쪽이 정한다. 기록 카드는 달린 시각의 색을
// 쓰고(`TimeOfDaySurface`), 목표 카드는 Primary 를 쓴다.

import { LinearGradient } from "expo-linear-gradient";
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

/**
 * 빛이 닿지 않는 반대쪽 구석에 까는 어둠.
 *
 * 빛만 얹으면 카드가 한쪽만 밝고 나머지는 평평한 회색이라, 번진 것이
 * 아니라 색종이를 덧댄 것으로 보인다. 반대쪽을 조금 더 눌러 주면
 * 카드 전체에 기울기가 생겨 한 덩어리가 빛을 받는 모양이 된다.
 *
 * 색은 앱 배경색이다. 검정을 쓰면 카드가 배경보다 어두워지는 자리가
 * 생겨, 떠 있는 카드가 바닥보다 아래로 꺼진 것처럼 보인다.
 */
const SHADE = {
    colors: ["rgba(17, 17, 17, 0)", "rgba(17, 17, 17, 0.55)"] as const,
    start: { x: 1, y: 0 },
    end: { x: 0, y: 1 },
} as const;

/**
 * 빛이 고이는 자리.
 *
 * 띠가 아니라 고인 자리다. 선형으로 깔면 카드가 위아래 두 토막으로 잘려
 * 보이고, 둥글게 번져야 빛이 어디서 들어오는지가 읽힌다.
 * 오른쪽 위다 — 빛은 위에서 온다.
 */
const CENTER = { x: 0.82, y: 0.08 };
const RADIUS = { x: 1.05, y: 1.15 };

interface BloomSurfaceProps {
    color: string;
    /** 중심의 진하기. */
    peak: number;
    /** 중간쯤의 진하기. 여기서 가장자리까지는 0 으로 사라진다. */
    mid: number;
}

export function BloomSurface({ color, peak, mid }: BloomSurfaceProps) {
    /**
     * 그라디언트 이름이 겹치지 않게 한다.
     *
     * SVG 의 id 는 한 화면 안에서 하나여야 한다. 고정된 이름을 쓰면
     * 카드가 여럿일 때 뒤에 그려진 것이 앞의 것을 덮어쓴다. 기록 목록은
     * 카드가 줄줄이 서는 자리라 실제로 겹친다.
     */
    const gradientId = `bloom-${useId()}`;

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {/* 반대쪽 구석. 먼저 깔아 빛이 그 위에 온다. */}
            <LinearGradient
                colors={SHADE.colors}
                start={SHADE.start}
                end={SHADE.end}
                style={StyleSheet.absoluteFill}
            />
            {/* 고인 빛. 둥글게 번지므로 선형으로는 그릴 수 없어 SVG 로 그린다. */}
            <Svg style={StyleSheet.absoluteFill}>
                <Defs>
                    <RadialGradient
                        id={gradientId}
                        cx={CENTER.x}
                        cy={CENTER.y}
                        rx={RADIUS.x}
                        ry={RADIUS.y}
                    >
                        <Stop offset={0} stopColor={color} stopOpacity={peak} />
                        <Stop
                            offset={0.45}
                            stopColor={color}
                            stopOpacity={mid}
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
