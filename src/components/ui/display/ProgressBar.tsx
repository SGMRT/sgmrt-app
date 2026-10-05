// ProgressBar.tsx
import { useEffect, useMemo, useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { LinearGradient } from "expo-linear-gradient";
import { goalProgressGradient } from "@/src/design-system/tokens/gradient";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

interface ProgressBarProps {
    progress: number;
    onChange?: (p: number) => void;
    onCommit?: (p: number) => void;
    backgroundColor?: string;
    duration?: number;
    controller?: boolean;
    interactive?: boolean;
    /**
     * 차오른 자리를 그라디언트로 채운다.
     *
     * 기본값은 꺼짐이다. 재생 스크러버처럼 "지금 어디를 보고 있나" 를
     * 가리키는 띠에서는 색이 흐르면 위치가 아니라 양으로 읽힌다.
     * 목표처럼 **쌓여 가는 것**을 말하는 띠에만 켠다.
     */
    gradient?: boolean;
}

export const ProgressBar = ({
    progress,
    onChange,
    onCommit,
    backgroundColor = darkTheme.uiUp,
    duration = 300,
    controller = true,
    interactive = true,
    gradient = false,
}: ProgressBarProps) => {
    const [barWidth, setBarWidth] = useState(0);
    const onLayout = (e: LayoutChangeEvent) => {
        setBarWidth(e.nativeEvent.layout.width);
    };

    const pct = useSharedValue(0);

    const accNow = useMemo(() => {
        const clamped = Number.isFinite(progress)
            ? Math.max(0, Math.min(1, progress))
            : 0;
        return Math.round(clamped * 100);
    }, [progress]);

    useEffect(() => {
        const clamped = Number.isFinite(progress)
            ? Math.max(0, Math.min(1, progress))
            : 0;
        pct.value = withTiming(clamped * 100, { duration });
    }, [progress, duration]);

    const barStyle = useAnimatedStyle(() => ({
        width: `${pct.value}%`,
    }));

    const controllerRadius = 8.5; // 17px / 2
    const controllerStyle = useAnimatedStyle(() => {
        if (barWidth <= 0) return {};
        const x = (pct.value / 100) * barWidth - controllerRadius;
        return { transform: [{ translateX: x }] };
    });

    const pan = Gesture.Pan()
        .enabled(interactive)
        .onBegin((e) => {
            if (barWidth <= 0) return;
            const x = Math.max(0, Math.min(barWidth, e.x));
            const p01 = x / barWidth;
            pct.value = p01 * 100;
            if (onChange) runOnJS(onChange)(p01);
        })
        .onChange((e) => {
            if (barWidth <= 0) return;
            const x = Math.max(0, Math.min(barWidth, e.x));
            const p01 = x / barWidth;
            pct.value = p01 * 100;
            if (onChange) runOnJS(onChange)(p01);
        })
        .onEnd((e) => {
            if (barWidth <= 0) return;
            const x = Math.max(0, Math.min(barWidth, e.x));
            const p01 = x / barWidth;
            pct.value = withTiming(p01 * 100, {
                duration: Math.min(200, duration),
            });
            if (onCommit) runOnJS(onCommit)(p01);
        });

    return (
        <GestureDetector gesture={pan}>
            <View
                onLayout={onLayout}
                style={[styles.container, { backgroundColor }]}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: accNow }}
            >
                {/* 진행 바 */}
                <Animated.View style={[styles.progress, barStyle]}>
                    {gradient && (
                        <LinearGradient
                            colors={goalProgressGradient.colors}
                            locations={goalProgressGradient.locations}
                            start={goalProgressGradient.start}
                            end={goalProgressGradient.end}
                            style={styles.gradientFill}
                        />
                    )}
                </Animated.View>
                {/* 컨트롤러 (원) */}
                {controller && barWidth > 0 && (
                    <Animated.View
                        style={[styles.controller, controllerStyle]}
                    />
                )}
            </View>
        </GestureDetector>
    );
};

const styles = StyleSheet.create({
    container: {
        width: "100%",
        height: 8,
        borderRadius: radius.full,
        overflow: "visible",
    },
    progress: {
        height: "100%",
        borderRadius: radius.full,
        backgroundColor: darkTheme.primary,
        // 그라디언트를 띠의 둥근 끝 안에서 자른다.
        // 자르지 않으면 모서리 바깥으로 네모난 귀가 비어져 나온다.
        overflow: "hidden",
    },
    gradientFill: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: radius.full,
    },
    controller: {
        width: 17,
        height: 17,
        borderRadius: radius.full,
        backgroundColor: darkTheme.primary,
        position: "absolute",
        top: -4.5,
    },
});
