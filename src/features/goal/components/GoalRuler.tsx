import { Typography } from "@/src/components/ui";
import { darkTheme } from "@/src/design-system/themes/dark";
import { radius } from "@/src/design-system/tokens/radius";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
    cancelAnimation,
    runOnJS,
    useAnimatedReaction,
    useAnimatedStyle,
    useSharedValue,
    withDecay,
    withSpring,
} from "react-native-reanimated";

/**
 * 1km 이 차지하는 가로 길이.
 *
 * 12 는 손가락이 한 번 쓸어서 닿을 만한 폭과, 눈금이 서로 붙어 보이지 않는
 * 폭이 만나는 자리다. 더 좁히면 10km 와 11km 를 손끝으로 가려낼 수 없고,
 * 더 넓히면 6km 에서 30km 로 가는 데 화면을 세 번 쓸어야 한다.
 */
const PITCH = 12;

/** 숫자를 적는 간격. 5 마다 적으면 라벨 사이가 60 이라 서로 닿지 않는다. */
const LABEL_EVERY = 5;

/** 숫자 한 칸의 너비. 세 자리까지 한 줄에 담긴다. */
const LABEL_WIDTH = 40;

const TRACK_HEIGHT = 44;
/** 가장자리에서 눈금이 사라지는 폭. */
const FADE_WIDTH = 32;

interface GoalRulerProps {
    value: number;
    onChange: (value: number) => void;
    min: number;
    max: number;
}

/**
 * 끌어서 굴리는 눈금자.
 *
 * 버튼 넷(-5·-1·+1·+5)으로 값을 옮기던 자리를 대신한다. 버튼은 한 번에
 * 정해진 만큼만 움직여, 6km 에서 30km 로 가려면 다섯 번을 눌러야 했다.
 * 끌면 손가락이 움직인 만큼 값이 따라오므로 멀리 갈 때는 빠르게 가고
 * 한 칸을 고칠 때는 천천히 갈 수 있다.
 *
 * 손을 떼면 관성으로 미끄러지다가 가장 가까운 눈금에 앉는다. 값은 정수
 * 킬로미터라 중간에 멈추면 안 되고, 미끄러지는 동안에도 가운데를 지나는
 * 숫자가 그대로 읽힌다.
 */
export function GoalRuler({ value, onChange, min, max }: GoalRulerProps) {
    const [width, setWidth] = useState(0);
    const onLayout = (e: LayoutChangeEvent) =>
        setWidth(e.nativeEvent.layout.width);

    /** 가운데 선이 가리키는 자리. (value - min) * PITCH 와 같다. */
    const offset = useSharedValue((value - min) * PITCH);
    const start = useSharedValue(0);
    const maxOffset = (max - min) * PITCH;

    /**
     * 바깥에서 값이 바뀌면 눈금자도 그 자리로 간다.
     *
     * 시트를 다시 열거나 초기화를 눌렀을 때다. 끌고 있는 중에 들어온 값은
     * 방금 내가 내보낸 것이므로, 이미 그 자리에 있으면 움직이지 않는다.
     */
    useEffect(() => {
        const target = (value - min) * PITCH;
        if (Math.abs(offset.value - target) < PITCH / 2) return;
        cancelAnimation(offset);
        offset.value = withSpring(target, { damping: 20, stiffness: 180 });
    }, [value, min, offset]);

    // 눈금을 하나 지날 때마다 손끝에 걸린다.
    // 숫자가 바뀐 것을 눈으로만 알리면, 끄는 동안 값을 보려고 손가락이
    // 가린 자리를 피해 고개를 움직이게 된다.
    const tick = () => Haptics.selectionAsync();

    useAnimatedReaction(
        () => Math.round(offset.value / PITCH) + min,
        (current, previous) => {
            if (previous === null || current === previous) return;
            if (current < min || current > max) return;
            runOnJS(onChange)(current);
            runOnJS(tick)();
        }
    );

    const pan = Gesture.Pan()
        .onBegin(() => {
            cancelAnimation(offset);
            start.value = offset.value;
        })
        // 손가락을 왼쪽으로 끌면 눈금자가 왼쪽으로 흘러 큰 수가 들어온다.
        // 종이 자를 손으로 미는 것과 같은 방향이다.
        .onChange((e) => {
            offset.value = Math.max(
                0,
                Math.min(maxOffset, start.value - e.translationX)
            );
        })
        .onEnd((e) => {
            offset.value = withDecay(
                {
                    velocity: -e.velocityX,
                    clamp: [0, maxOffset],
                    deceleration: 0.992,
                },
                (finished) => {
                    // 미끄러지는 도중에 다시 잡으면 이 자리가 호출되는데,
                    // 그때 스냅을 걸면 손가락이 끄는 값과 스냅이 서로 당긴다.
                    // 끝까지 미끄러진 경우에만 앉힌다.
                    if (!finished) return;
                    // 값은 정수 킬로미터라 눈금 사이에서 멈추면 안 된다
                    offset.value = withSpring(
                        Math.round(offset.value / PITCH) * PITCH,
                        {
                            damping: 20,
                            stiffness: 200,
                            // 눈금을 지나쳤다 돌아오면 값이 한 칸 올랐다
                            // 내려가 보여, 어디에 앉는지가 흔들린다
                            overshootClamping: true,
                        }
                    );
                }
            );
        });

    /**
     * 양 끝에 더 그리는 눈금의 수.
     *
     * 고른 값이 가운데에 서므로, 1km 를 고르면 그 왼쪽은 그릴 것이 없어
     * 화면 절반이 통째로 빈다. 눈금자가 거기서 끊긴 것이 아니라 아예
     * 없는 것처럼 보여, 끌 수 있다는 것조차 읽히지 않았다.
     *
     * 고를 수 없는 자리에도 눈금을 그리되 흐리게 둔다. 자가 이어진다는 것은
     * 보이고, 흐린 눈금은 "여기까지" 를 말한다. 화면 절반을 채울 만큼만
     * 그리면 되므로 폭을 알고 나서 센다.
     */
    const pad = width > 0 ? Math.ceil(width / 2 / PITCH) + 1 : 0;

    /**
     * 눈금이 커서와 정확히 겹치게 한다.
     *
     * 눈금은 제 칸(`PITCH`) 한가운데에 서고 커서는 화면 한가운데에 선다.
     * 칸의 왼쪽 끝을 화면 가운데에 맞추면 눈금은 늘 **반 칸(6)만큼 오른쪽**에
     * 서게 된다. 손으로 풀어 보면 값이 무엇이든 어긋남이 +6 으로 같다.
     *
     * 그 반 칸을 빼면 모든 값에서 눈금 중심과 커서 중심이 같아진다.
     */
    const stripStyle = useAnimatedStyle(() => ({
        transform: [
            {
                translateX:
                    width / 2 - offset.value - pad * PITCH - PITCH / 2,
            },
        ],
    }));

    const ticks = [];
    for (let km = min - pad; km <= max + pad; km += 1) {
        const outside = km < min || km > max;
        const labelled = !outside && km % LABEL_EVERY === 0;
        ticks.push(
            <View key={km} style={styles.slot}>
                <View
                    style={[
                        styles.tick,
                        labelled && styles.tickLabelled,
                        outside && styles.tickOutside,
                    ]}
                />
                {/* 숫자는 칸 밖으로 넘쳐도 된다.
                    한 칸은 1km 라 12 밖에 안 되는데 두 자리 숫자는 그보다
                    넓다. 칸 안에 가두면 글자가 줄바꿈되어 `10` 이 `1` 로,
                    `15` 가 `1` 로 보였다. 자리를 차지하지 않는 겹으로 띄워
                    눈금 가운데를 기준으로 좌우로 퍼지게 둔다. */}
                {labelled && (
                    <Typography
                        variant="caption1"
                        color="gray50"
                        numberOfLines={1}
                        style={styles.label}
                    >
                        {km}
                    </Typography>
                )}
            </View>
        );
    }

    return (
        <GestureDetector gesture={pan}>
            <View style={styles.container} onLayout={onLayout}>
                {width > 0 && (
                    <Animated.View style={[styles.strip, stripStyle]}>
                        {ticks}
                    </Animated.View>
                )}

                {/* 가장자리에서 눈금이 사라진다.
                    끝을 그대로 자르면 눈금자가 상자 안에 갇힌 그림으로 보이고,
                    사라지게 두면 양옆으로 더 이어진다는 것이 읽힌다.

                    시트 면이 한 색(uiBackground)이라 같은 색을 겹쳐 지운다.
                    여러 겹이 깔린 자리였다면 색을 맞출 수 없어 마스크를
                    써야 하지만, 여기는 뒤에 그 한 색뿐이다. */}
                <LinearGradient
                    colors={[darkTheme.uiBackground, "rgba(17,17,17,0)"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.fade, styles.fadeLeft]}
                    pointerEvents="none"
                />
                <LinearGradient
                    colors={["rgba(17,17,17,0)", darkTheme.uiBackground]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.fade, styles.fadeRight]}
                    pointerEvents="none"
                />

                {/* 지금 고른 자리. 눈금 위에 얹혀야 어느 눈금인지 가리킨다. */}
                <View style={styles.cursor} pointerEvents="none" />
            </View>
        </GestureDetector>
    );
}

const styles = StyleSheet.create({
    container: {
        height: TRACK_HEIGHT,
        overflow: "hidden",
        justifyContent: "flex-start",
    },
    strip: {
        flexDirection: "row",
        alignItems: "flex-start",
    },
    // 한 칸은 1km 다. 눈금은 칸 가운데에 선다.
    slot: {
        width: PITCH,
        alignItems: "center",
    },
    /**
     * 눈금 아래에 적는 숫자.
     *
     * 폭 40 은 세 자리(`200`)까지 한 줄에 담기는 너비다. 칸(12)을 기준으로
     * 좌우가 같은 만큼 넘치도록 왼쪽으로 그 차이의 절반을 당긴다.
     */
    label: {
        position: "absolute",
        top: 22,
        width: LABEL_WIDTH,
        left: (PITCH - LABEL_WIDTH) / 2,
        textAlign: "center",
    },
    tick: {
        width: 2,
        height: 10,
        borderRadius: radius.full,
        backgroundColor: darkTheme.ui04,
    },
    // 숫자가 붙는 눈금은 길게 둬서 어디를 세는지 알린다
    tickLabelled: {
        height: 18,
        backgroundColor: darkTheme.ui06,
    },
    // 고를 수 없는 자리. 자가 이어진다는 것만 보이고 더 읽히지는 않는다
    tickOutside: {
        opacity: 0.25,
    },
    fade: {
        position: "absolute",
        top: 0,
        bottom: 0,
        width: FADE_WIDTH,
    },
    fadeLeft: {
        left: 0,
    },
    fadeRight: {
        right: 0,
    },
    /**
     * 가운데를 가리키는 선.
     *
     * 눈금(2)보다 굵게 두지 않는다. 굵게 하면 가리키는 자리가 한 눈금보다
     * 넓어져 어느 칸인지 되묻게 된다. 같은 굵기에 색만 Primary 로 올린다.
     */
    cursor: {
        position: "absolute",
        left: "50%",
        marginLeft: -1,
        top: 0,
        width: 2,
        height: 22,
        borderRadius: radius.full,
        backgroundColor: darkTheme.primary,
    },
});
