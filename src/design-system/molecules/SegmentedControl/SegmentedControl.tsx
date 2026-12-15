// Ghost Runner Design System - SegmentedControl
//
// 한 덩어리 안에서 보여 줄 내용을 바꾸는 택일이다.
// 화면의 갈래를 고르는 Tabs 와는 자리가 다르다.
//
//   Tabs              화면 제목 바로 아래. 이 화면이 무엇으로 갈리는지 말한다.
//   SegmentedControl  카드 안. 이 카드가 무엇을 보여 줄지 말한다.
//
// 그래서 생김새도 다르다. Tabs 는 밑줄만 긋고 물러나지만, 이것은 제 테두리를
// 가진 한 덩어리로 서야 "이 안에서만 바뀐다" 는 범위가 읽힌다.
// 밑줄로 두면 카드 안에 또 하나의 화면 머리가 생겨, 어디까지가 한 화면인지 흐려진다.
//
// 면은 두 층이다. 깔린 트랙은 카드 위에 한 단계 올라간 uiUp 이고,
// 고름을 나타내는 상자는 거기서 한 단계 더 오른 ui02 다.
// 고름을 강조색으로 칠하지 않는다. 강조색은 주 행동 몫이고,
// 어느 쪽도 중립인 택일에 쓰면 화면에 강조가 둘이 된다.
//
// 상자는 칸 사이를 미끄러진다. 툭 바뀌면 상자가 옮겨 간 것이 아니라
// 두 개가 깜빡인 것으로 보인다.

import { useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, View } from "react-native";
import Animated, {
    useAnimatedStyle,
    useDerivedValue,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { Typography } from "@/src/components/ui";
import { BUTTON_SIZE } from "../../atoms/Button";
import { darkTheme } from "../../themes/dark";
import { duration, easing, pressScale } from "../../tokens/motion";
import { radius } from "../../tokens/radius";
import { spacing } from "../../tokens/spacing";

/**
 * 트랙 높이와 그 안쪽 여백.
 *
 * 높이는 보조 버튼과 같은 규칙을 따른다. 이것도 카드 안에 놓여
 * "보여 줄 것을 바꾸는" 보조 조작이라, 같은 자리의 버튼과 키가 다르면
 * 한 줄에 나란히 설 때 둘이 어긋나 보인다.
 * 숫자를 베껴 적지 않고 버튼의 사다리에서 직접 가져와,
 * 그쪽이 바뀌면 여기도 따라오게 한다.
 *
 * 상자는 트랙에서 여백만큼 작아진다.
 */
const TRACK_HEIGHT = BUTTON_SIZE.small.height;
const TRACK_PADDING = 2;

export interface SegmentOption<K extends string> {
    key: K;
    title: string;
}

interface SegmentedControlProps<K extends string> {
    options: SegmentOption<K>[];
    selected: K;
    onSelect: (key: K) => void;
}

export function SegmentedControl<K extends string>({
    options,
    selected,
    onSelect,
}: SegmentedControlProps<K>) {
    const [width, setWidth] = useState(0);
    const reduceMotion = useReducedMotion();

    const index = Math.max(
        0,
        options.findIndex((o) => o.key === selected),
    );
    const inner = Math.max(0, width - TRACK_PADDING * 2);
    const segmentWidth = options.length > 0 ? inner / options.length : 0;

    // 폭을 재기 전에는 0 이라 상자를 그리지 않는다.
    // 재고 나서 처음 앉을 때는 미끄러지지 않아야 한다.
    // 화면이 열리자마자 상자가 왼쪽에서 달려오면 고르지도 않은 움직임이 생긴다.
    const measured = useSharedValue(false);
    const target = useDerivedValue(
        () => index * segmentWidth,
        [index, segmentWidth],
    );

    const thumbStyle = useAnimatedStyle(() => {
        const x = target.value;
        if (!measured.value) {
            measured.value = true;
            return { width: segmentWidth, transform: [{ translateX: x }] };
        }
        return {
            width: segmentWidth,
            transform: [
                {
                    // 있던 것이 다른 자리로 옮겨 가는 움직임이라 inOut 이다.
                    // 떠날 때와 닿을 때가 모두 느려야 눈이 따라간다.
                    translateX: reduceMotion
                        ? x
                        : withTiming(x, {
                              duration: duration.normal,
                              easing: easing.inOut,
                          }),
                },
            ],
        };
    }, [segmentWidth, reduceMotion]);

    const onLayout = (e: LayoutChangeEvent) =>
        setWidth(e.nativeEvent.layout.width);

    return (
        <View style={styles.track} onLayout={onLayout}>
            {segmentWidth > 0 && (
                <Animated.View style={[styles.thumb, thumbStyle]} />
            )}
            {options.map((option) => (
                <Segment
                    key={option.key}
                    title={option.title}
                    selected={option.key === selected}
                    onPress={() => onSelect(option.key)}
                />
            ))}
        </View>
    );
}

function Segment({
    title,
    selected,
    onPress,
}: {
    title: string;
    selected: boolean;
    onPress: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const scale = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const press = (down: boolean) => {
        if (reduceMotion) return;
        scale.value = withTiming(down ? pressScale.wide : 1, {
            duration: duration.press,
        });
    };

    return (
        <Pressable
            onPress={onPress}
            onPressIn={() => press(true)}
            onPressOut={() => press(false)}
            style={styles.segment}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
        >
            {/* 고름은 상자로 드러난다. 글자는 거기에 밝기를 보탠다.
                움직임만으로 알리면 전환이 끝난 뒤에는 단서가 사라진다. */}
            <Animated.View style={animatedStyle}>
                <Typography
                    variant="subhead3"
                    color={selected ? "white" : "gray40"}
                >
                    {title}
                </Typography>
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    track: {
        flexDirection: "row",
        height: TRACK_HEIGHT,
        padding: TRACK_PADDING,
        backgroundColor: darkTheme.uiUp,
        borderRadius: radius.md,
    },
    // 트랙 안에 바짝 붙어 앉으므로 바깥 모서리에서 사이 여백을 뺀다.
    // md(8) - 여백(2) = 6 이고, 그것이 sm 이다.
    thumb: {
        position: "absolute",
        top: TRACK_PADDING,
        left: TRACK_PADDING,
        bottom: TRACK_PADDING,
        backgroundColor: darkTheme.ui02,
        borderRadius: radius.sm,
    },
    segment: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing[4],
    },
});
