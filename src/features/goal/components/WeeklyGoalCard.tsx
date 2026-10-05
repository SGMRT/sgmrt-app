import { ChevronIcon } from "@/assets/svgs/svgs";
import { ProgressBar, Typography } from "@/src/components/ui";
import { BloomSurface } from "@/src/design-system/atoms/BloomSurface";
import { GlassEdge } from "@/src/design-system/atoms/GlassEdge";
import { darkTheme } from "@/src/design-system/themes/dark";
import {
    floatingGlassBlur,
    floatingGlassSurface,
    floatingRim,
    floatingShadow,
} from "@/src/design-system/tokens/floating";
import { screenGutter } from "@/src/design-system/tokens/layout";
import {
    duration,
    pressScale,
    spring,
} from "@/src/design-system/tokens/motion";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { BlurView } from "expo-blur";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withSpring,
    withTiming,
} from "react-native-reanimated";

/**
 * 진행 바가 지나가는 자리의 색.
 *
 * 면 토큰(`uiUp`)을 쓰지 않는다. 이 카드는 지도 위에 떠 있어 뒤로 무엇이
 * 지나갈지 알 수 없다. 불투명한 회색을 깔면 밝은 지도 위에서는 그 띠만
 * 어둡게 떠 보이고, 어두운 지도 위에서는 아예 사라진다.
 * 흰색을 옅게 쓰면 뒤가 무엇이든 그만큼 밝아져 띠가 늘 같은 세기로 읽힌다.
 */
const TRACK_COLOR = "rgba(255, 255, 255, 0.14)";

interface WeeklyGoalCardProps {
    /** 이번 주에 달린 거리(km). 아직 받아오는 중이면 null. */
    distanceKm: number | null;
    /** 이번 주에 달리기로 한 거리(km). 아직 정하지 않았으면 null. */
    targetKm: number | null;
    /** 이번 주가 끝나기까지 남은 날. 오늘을 셈에 넣는다. */
    daysLeft: number;
    onPress: () => void;
}

/**
 * 지도 위에 떠서 이번 주 목표를 말하는 카드.
 *
 * 이 카드가 지도 위에 있는 까닭은, 목표가 "보러 가는 것" 이 아니라
 * "열면 보이는 것" 이라야 하기 때문이다. 기록 탭 안에 두면 이미 달린
 * 사람만 보고, 정작 아직 안 달린 사람은 보지 않는다.
 *
 * 세 줄이다 — 언제까지인지, 얼마나 왔는지, 그리고 그것을 한눈에 말하는 띠.
 * 지도를 가리는 것이라 이보다 길어지면 안 된다.
 */
export function WeeklyGoalCard({
    distanceKm,
    targetKm,
    daysLeft,
    onPress,
}: WeeklyGoalCardProps) {
    const reduceMotion = useReducedMotion();
    const scale = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const press = (down: boolean) => {
        if (reduceMotion) return;
        scale.value = down
            ? withTiming(pressScale.wide, { duration: duration.press })
            : withSpring(1, spring.press);
    };

    const isEmpty = targetKm === null;
    const isLoading = distanceKm === null;
    const done = !isEmpty && !isLoading && distanceKm >= targetKm;
    const progress = isEmpty || isLoading ? 0 : distanceKm / targetKm;

    return (
        <Animated.View style={[styles.shadow, animatedStyle]}>
            <Pressable
                onPress={onPress}
                onPressIn={() => press(true)}
                onPressOut={() => press(false)}
                accessibilityRole="button"
                accessibilityLabel={
                    isEmpty
                        ? "이번 주에 달릴 거리 정하기"
                        : `이번 주 목표 ${targetKm}킬로미터 가운데 ${
                              distanceKm?.toFixed(1) ?? "확인 중"
                          }킬로미터를 달렸습니다. 목표 바꾸기`
                }
            >
                <BlurView
                    intensity={floatingGlassBlur}
                    tint="dark"
                    style={styles.card}
                >
                    {/* 기록 카드와 같은 번짐이다. 거기서는 달린 시각이 색을
                        정하지만 여기서는 Primary 로 고정이다. 이 카드는
                        기록이 아니라 **달리라는 권유**이고, 달리는 일을
                        뜻하는 색은 이 앱에서 하나뿐이다.

                        세기는 기록 카드(0.18)보다 낮은 0.13 이다. 라임은
                        명도가 높아 같은 알파로도 더 멀리 번지고, 이 카드는
                        지도 위에 떠 있어 뒤가 밝을 수 있다.

                        유리 안쪽에 깔린다. 바깥에 두면 블러가 번짐까지
                        흐려 색이 탁해진다. */}
                    <BloomSurface
                        color={darkTheme.primary}
                        peak={0.13}
                        mid={0.045}
                    />
                    {/* 가장자리의 빛. 기록 카드와 같은 선이다. */}
                    <GlassEdge radius={radius.base} />

                    {isEmpty ? (
                        /* 목표를 아직 안 걸었을 때.
                           한 줄로 둔다. 비어 있는 것을 세 줄로 말하면
                           빈 자리가 채워진 자리보다 커진다. */
                        <View style={styles.emptyRow}>
                            {/* 무엇을 정하는지 밝힌다. "목표" 만으로는
                                거리인지 횟수인지 알 수 없어, 눌러 보기
                                전까지는 무엇이 열릴지 짐작할 수 없다. */}
                            <Typography variant="subhead3" color="white">
                                이번 주에 달릴 거리를 정해 보세요
                            </Typography>
                            <ChevronIcon color={darkTheme.ui06} />
                        </View>
                    ) : (
                        <>
                            <View style={styles.head}>
                                <Typography
                                    variant="mini"
                                    color={done ? "primary" : "gray50"}
                                >
                                    {done ? "이번 주 목표를 달성했어요" : "이번 주"}
                                </Typography>
                                {/* 남은 날은 달성한 뒤에는 말하지 않는다.
                                    다 한 사람에게 남은 날은 재촉이 된다. */}
                                {!done && (
                                    <Typography variant="mini" color="gray50">
                                        {daysLeft}일 남음
                                    </Typography>
                                )}
                            </View>

                            {/* 달린 거리와 목표는 밑선에서 만난다.
                                가운데를 맞추면 작은 쪽이 떠 보인다. */}
                            <View style={styles.value}>
                                <Typography
                                    variant="statValueCompact"
                                    color={done ? "primary" : "white"}
                                >
                                    {isLoading
                                        ? "--"
                                        : distanceKm.toFixed(1)}
                                </Typography>
                                <Typography variant="subhead3" color="gray50">
                                    / {targetKm} km
                                </Typography>
                            </View>

                            <ProgressBar
                                progress={progress}
                                controller={false}
                                interactive={false}
                                gradient
                                backgroundColor={TRACK_COLOR}
                            />
                        </>
                    )}
                </BlurView>
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    /**
     * 그림자와 유리를 두 겹으로 나눈다.
     *
     * iOS 에서 `overflow: hidden` 은 그림자까지 함께 잘라내므로, 블러를
     * 둥글게 자르는 일과 그림자를 드리우는 일을 한 뷰가 겸할 수 없다.
     * 탭 바 알약이 같은 까닭으로 같은 모양을 하고 있다.
     */
    shadow: {
        marginHorizontal: screenGutter,
        borderRadius: radius.base,
        boxShadow: floatingShadow,
    },
    card: {
        borderRadius: radius.base,
        overflow: "hidden",
        backgroundColor: floatingGlassSurface,
        borderWidth: 1,
        borderColor: floatingRim,
        padding: spacing[16],
        gap: spacing[8],
    },
    head: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    value: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: spacing[4],
    },
    emptyRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
});
