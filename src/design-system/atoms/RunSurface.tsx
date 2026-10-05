// Ghost Runner Design System - 러닝 시작 버튼의 면
//
// 러닝을 시작하는 버튼은 둘이다. 지도의 "러닝 시작" 과 코스 시트의
// "고스트와 러닝" 이고, 둘은 생긴 컴포넌트가 다르다(ActionButton / Button).
// 면을 각자 그리면 한쪽만 고쳐지므로 면은 여기 한 곳에서만 만든다.
//
// 이 면은 제 크기를 갖지 않는다. 부르는 쪽 상자를 꽉 채우고,
// 모서리만 받아 그 상자에 맞춘다.

import { StyleSheet, View } from "react-native";
import Animated, { AnimatedStyle } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import type { ViewStyle } from "react-native";
import {
    runGradient,
    runGradientBloom,
    runGradientCore,
    runGradientBorder,
    runGradientInnerGlow,
    runGradientShadedBorder,
    runGradientSheen,
} from "../tokens/gradient";

interface RunSurfaceProps {
    /**
     * 가운데를 어둡게 눌러 앉힌다.
     *
     * 흰 글리프가 앉는 자리에만 켠다. 검은 글자가 앉는 넓은 버튼에서 켜면
     * 이번에는 그 글자가 사라진다. 바닥의 밝기는 그 위에 무엇이 앉느냐가 정한다.
     *
     * 켜면 흰 번짐과 윗빛은 그리지 않는다. 가운데를 어둡게 하려는데
     * 같은 자리를 밝히는 겹을 함께 두면 서로 상쇄돼 둘 다 흐려진다.
     */
    shaded?: boolean;
    /** 부르는 쪽 상자의 모서리. 면이 그 상자를 꽉 채우므로 같은 값이어야 한다. */
    radius: number;
    /**
     * 누름을 나타내는 어두운 막의 투명도.
     *
     * 투명도만 받고 색은 여기서 정한다. 부르는 쪽이 색까지 넘기면
     * 화면마다 누름이 달라 보인다.
     */
    pressTintStyle?: AnimatedStyle<ViewStyle>;
}

export function RunSurface({
    radius,
    shaded = false,
    pressTintStyle,
}: RunSurfaceProps) {
    return (
        <>
            {/* 흐르는 면과 그 위의 빛, 누름의 막을 한 상자 안에서 자른다.
                바깥에 그림자가 걸려 있으므로 자르는 일은 이 안쪽 상자가 맡는다.
                같은 뷰가 자르기와 그림자를 겸하면 iOS 에서 그림자가 함께 잘린다. */}
            <View
                style={[
                    StyleSheet.absoluteFill,
                    { borderRadius: radius, overflow: "hidden" },
                ]}
                pointerEvents="none"
            >
                <LinearGradient
                    colors={runGradient.colors}
                    locations={runGradient.locations}
                    start={runGradient.start}
                    end={runGradient.end}
                    style={StyleSheet.absoluteFill}
                />
                {/* 둥글게 번지는 겹. 가운데가 밝은 빛이거나, 가운데가 어두운 그늘이다.
                    expo-linear-gradient 는 선형만 그릴 수 있어 SVG 로 그린다. */}
                {(() => {
                    const g = shaded ? runGradientCore : runGradientBloom;
                    const id = shaded ? "runCore" : "runBloom";
                    return (
                        <Svg style={StyleSheet.absoluteFill}>
                            <Defs>
                                <RadialGradient
                                    id={id}
                                    cx={g.center.x}
                                    cy={g.center.y}
                                    rx={g.radius.x}
                                    ry={g.radius.y}
                                >
                                    {g.stops.map((s) => (
                                        <Stop
                                            key={s.offset}
                                            offset={s.offset}
                                            stopColor={g.color}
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
                    );
                })()}
                {/* 위에서 받는 빛. 상자의 위쪽 절반만 덮는다.
                    가운데를 눌러 앉히는 면에는 두지 않는다. */}
                {!shaded && (
                    <LinearGradient
                        colors={runGradientSheen.colors}
                        start={runGradientSheen.start}
                        end={runGradientSheen.end}
                        style={styles.sheen}
                    />
                )}
                {/* 안쪽 가장자리에 고이는 Primary 빛.
                    눌러 앉힌 면에만 둔다. 밝은 면에서는 빛이 면보다
                    어둡지 않아 번지는 것이 아니라 때처럼 보인다.

                    자르는 상자 **안**에 둔다. 안쪽으로 번지는 빛이므로
                    잘릴 것이 없고, 모서리를 따라 고여야 한다. */}
                {shaded && (
                    <View
                        style={[
                            StyleSheet.absoluteFill,
                            { boxShadow: runGradientInnerGlow },
                        ]}
                        pointerEvents="none"
                    />
                )}
                {pressTintStyle && (
                    <Animated.View
                        style={[
                            StyleSheet.absoluteFill,
                            styles.pressTint,
                            pressTintStyle,
                        ]}
                    />
                )}
            </View>
            {/* 가장자리 선은 자르는 상자 바깥에 둔다.
                안에 두면 선의 바깥쪽 절반이 잘려 두께가 반으로 보인다. */}
            <View
                style={[
                    StyleSheet.absoluteFill,
                    {
                        borderRadius: radius,
                        borderWidth: 1,
                        borderColor: shaded
                            ? runGradientShadedBorder
                            : runGradientBorder,
                    },
                ]}
                pointerEvents="none"
            />
        </>
    );
}

const styles = StyleSheet.create({
    sheen: {
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        height: "50%",
    },
    pressTint: {
        backgroundColor: "#000000",
    },
});
