// Ghost Runner Design System - 시간대의 빛이 깔린 면
//
// 이 면은 제 크기를 갖지 않는다. 부르는 쪽 상자를 꽉 채우고,
// 자르는 일도 부르는 쪽이 맡는다. `RunSurface` 와 같은 꼴이다.

import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import {
    timeOfDayBloom,
    timeOfDayShade,
    type TimeOfDay,
} from "../tokens/timeOfDay";

interface TimeOfDaySurfaceProps {
    timeOfDay: TimeOfDay;
}

/**
 * 카드 위에 깔리는 시간대의 빛.
 *
 * 면을 바꾸지 않는다. 카드의 바탕은 그대로 `ui01` 이고 그 위에 빛 한 겹과
 * 반대쪽 그늘 한 겹만 얹는다. 그래서 이 조각을 빼도 카드는 멀쩡하다.
 *
 * `pointerEvents="none"` 인 것은 이것이 카드 **위**에 깔리기 때문이다.
 * 아래에 두면 카드 바탕색에 가려 보이지 않고, 위에 두면서 손가락을
 * 막지 않으려면 스스로 비켜 줘야 한다.
 */
export function TimeOfDaySurface({ timeOfDay }: TimeOfDaySurfaceProps) {
    const bloom = timeOfDayBloom[timeOfDay];
    const id = `timeOfDay-${timeOfDay}`;

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {/* 빛이 닿지 않는 반대쪽 구석. 먼저 깔아 빛이 그 위에 온다. */}
            <LinearGradient
                colors={timeOfDayShade.colors}
                start={timeOfDayShade.start}
                end={timeOfDayShade.end}
                style={StyleSheet.absoluteFill}
            />
            {/* 고인 빛. 둥글게 번지므로 선형으로는 그릴 수 없어 SVG 로 그린다. */}
            <Svg style={StyleSheet.absoluteFill}>
                <Defs>
                    <RadialGradient
                        id={id}
                        cx={bloom.center.x}
                        cy={bloom.center.y}
                        rx={bloom.radius.x}
                        ry={bloom.radius.y}
                    >
                        {bloom.stops.map((s) => (
                            <Stop
                                key={s.offset}
                                offset={s.offset}
                                stopColor={bloom.color}
                                stopOpacity={s.opacity}
                            />
                        ))}
                    </RadialGradient>
                </Defs>
                <Rect
                    x="0"
                    y="0"
                    width="100%"
                    height="100%"
                    fill={`url(#${id})`}
                />
            </Svg>
        </View>
    );
}
