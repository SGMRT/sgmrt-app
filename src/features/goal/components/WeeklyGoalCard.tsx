import { ChevronIcon, CloseIcon, FlagIcon } from "@/assets/svgs/svgs";
import { ProgressRing, Typography } from "@/src/components/ui";
import { darkTheme } from "@/src/design-system/themes/dark";
import {
    floatingGlassBlur,
    floatingGlassSurface,
    floatingRim,
    floatingShadow,
} from "@/src/design-system/tokens/floating";
import {
    duration,
    pressScale,
    easing,
} from "@/src/design-system/tokens/motion";
import { screenGutter } from "@/src/design-system/tokens/layout";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import {
    Pressable,
    StyleSheet,
    useWindowDimensions,
    View,
} from "react-native";
import { BlurView } from "expo-blur";
import Animated, {
    interpolate,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { useCallback, useState } from "react";

/**
 * 접었을 때의 한 변.
 *
 * 44 는 손가락이 닿는 가장 작은 크기다. 이보다 줄이면 지도를 더 보여
 * 주는 대신 누르기 어려워진다.
 *
 * 원이 아니라 모서리 둥근 네모다. 카드가 줄어든 것으로 읽혀야 다시
 * 펴진다는 것을 짐작할 수 있고, 모서리 반경이 펼쳤을 때와 같아서
 * 모서리를 줄곧 같은 값으로 그릴 수 있다.
 */
const FOLDED = 44;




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
 * 위젯처럼 짠다 — 위에 무엇에 대한 것인지, 아래 왼쪽에 큰 숫자와 단위,
 * 아래 오른쪽에 그것을 한눈에 말하는 고리.
 *
 * 예전에는 가로로 긴 띠가 셋째 줄을 통째로 가져갔다. 띠는 카드의 폭을
 * 다 쓰면서도 "얼마나 왔나" 하나만 말해, 지도를 가리는 넓이에 견주면
 * 값이 헐했다. 고리로 바꾸면 같은 말을 숫자 옆 빈자리에서 하므로
 * 카드가 한 줄 낮아진다. 지도를 가리는 것이라 낮을수록 좋다.
 */
export function WeeklyGoalCard({
    distanceKm,
    targetKm,
    daysLeft,
    onPress,
}: WeeklyGoalCardProps) {
    const reduceMotion = useReducedMotion();
    const { width: windowWidth } = useWindowDimensions();
    /**
     * 펼쳤을 때의 가로. 화면에서 좌우 여백을 뺀 값이다.
     *
     * 코스 셔플이 화면 아래로 내려가 이 줄을 혼자 쓰게 되었으므로
     * 가로를 다 쓴다. 둘이 한 줄에 서던 동안에는 230 으로 묶어 두었다.
     */
    const OPEN_WIDTH = windowWidth - screenGutter * 2;
    const scale = useSharedValue(1);

    /**
     * 0 이면 접힌 것, 1 이면 펼친 것.
     *
     * 열고 닫는 모든 움직임을 이 값 하나가 끈다. 상자의 크기도, 안쪽
     * 내용이 드러나는 것도, 아이콘이 사라지는 것도 같은 값을 보고
     * 움직이므로 서로 어긋날 수가 없다. 중간에 다시 누르면 스프링이
     * 가던 자리에서 방향만 바꾼다 — 끊었다 다시 시작하지 않는다.
     */
    const openSV = useSharedValue(1);
    const [open, setOpen] = useState(true);

    /**
     * 펼친 높이. 내용이 실제로 차지한 만큼을 재서 쓴다.
     *
     * 처음부터 116 을 들고 시작한다. 0 으로 두면 첫 프레임에서 카드가
     * 접힌 높이(44)로 그려졌다가 재고 난 뒤 튀어 오른다. 116 은 여백
     * 32 에 머리줄 17, 사이 8, 숫자와 단위 59 를 더한 값이고, 재고 나면
     * 실제 값으로 바뀐다.
     */
    const openHeight = useSharedValue(116);

    const toggle = useCallback(
        (next: boolean) => {
            setOpen(next);
            openSV.value = reduceMotion
                ? next
                    ? 1
                    : 0
                : /* 스프링이었다. 상자 크기를 스프링으로 몰면 목표 값을 지나쳤다
                     돌아오며 카드 전체가 출렁이고, 안의 글자와 고리까지 함께
                     흔들려 튀어 보였다. 지나침 없이 떠날 때와 닿을 때 모두
                     느려지는 곡선으로 바꾼다. 중간에 다시 누르면 지금 값에서
                     방향만 바꾼다. */
                  withTiming(next ? 1 : 0, {
                      duration: duration.morph,
                      easing: easing.inOut,
                  });
        },
        [openSV, reduceMotion],
    );

    const press = (down: boolean) => {
        if (reduceMotion) return;
        scale.value = down
            ? withTiming(pressScale.wide, { duration: duration.press })
            : withTiming(1, { duration: duration.fast, easing: easing.out });
    };

    /** 상자. 접힌 네모와 펼친 카드 사이를 오간다 */
    const boxStyle = useAnimatedStyle(() => ({
        width: interpolate(openSV.value, [0, 1], [FOLDED, OPEN_WIDTH]),
        height: interpolate(
            openSV.value,
            [0, 1],
            [FOLDED, openHeight.value || FOLDED],
        ),
        transform: [{ scale: scale.value }],
    }));

    /**
     * 접혔을 때 보이는 아이콘.
     *
     * 사라질 때 작아지며 흐려진다. 투명도만 쓰면 아이콘이 제자리에서
     * 유령처럼 옅어질 뿐이라, 카드에 자리를 내준 것으로 읽히지 않는다.
     */
    const iconStyle = useAnimatedStyle(() => ({
        opacity: interpolate(openSV.value, [0, 0.4], [1, 0], "clamp"),
        transform: [
            { scale: interpolate(openSV.value, [0, 0.4], [1, 0.25], "clamp") },
        ],
    }));

    /**
     * 안쪽 내용. 상자가 어느 만큼 열린 뒤에야 드러난다.
     *
     * 머리줄과 숫자가 같은 때에 나타나지 않고 조금 어긋나 있다. 한 번에
     * 다 나타나면 상자가 열리는 것과 내용이 드러나는 것이 한 동작으로
     * 뭉쳐 보인다. 여는 일은 자주 하는 일이 아니므로 순서를 보여 줄
     * 값어치가 있다.
     *
     * 시간이 아니라 **열린 정도**로 어긋나게 한다. 중간에 닫으면 내용도
     * 곧바로 되돌아간다. 시간으로 미뤄 두면 이미 닫히는 중인데 뒤늦게
     * 나타나는 조각이 생긴다.
     */
    const headStyle = useAnimatedStyle(() => ({
        opacity: interpolate(openSV.value, [0.42, 0.78], [0, 1], "clamp"),
    }));
    const bodyStyle = useAnimatedStyle(() => ({
        opacity: interpolate(openSV.value, [0.58, 0.94], [0, 1], "clamp"),
    }));

    const isEmpty = targetKm === null;
    const isLoading = distanceKm === null;
    const done = !isEmpty && !isLoading && distanceKm >= targetKm;
    const progress = isEmpty || isLoading ? 0 : distanceKm / targetKm;

    return (
        <Animated.View style={[styles.shadow, boxStyle]}>
            <Pressable
                style={styles.fill}
                onPress={() => (open ? onPress() : toggle(true))}
                onPressIn={() => press(true)}
                onPressOut={() => press(false)}
                accessibilityRole="button"
                accessibilityLabel={
                    !open
                        ? "이번 주 목표 펼치기"
                        : isEmpty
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

                    {/* 접혔을 때 보이는 것. 접힌 네모 한가운데에 선다.
                        펼쳐지는 동안에도 왼쪽 위 그 자리에 머물러 있어,
                        카드가 이 자리에서 자라 나온 것으로 읽힌다. */}
                    <Animated.View
                        style={[styles.folded, iconStyle]}
                        pointerEvents="none"
                    >
                        <FlagIcon
                            width={18}
                            height={18}
                            color={done ? darkTheme.primary : darkTheme.ui07}
                        />
                    </Animated.View>

                    {/* 펼친 내용.
                        가로를 펼친 값으로 못 박아 둔다. 상자가 줄어드는
                        동안 글자가 따라 접히면 안 되기 때문이다. 좁아지는
                        것은 잘려 가려지는 것이지 다시 흐르는 것이 아니다. */}
                    <View
                        style={{ width: OPEN_WIDTH }}
                        onLayout={(e) => {
                            openHeight.value = e.nativeEvent.layout.height;
                        }}
                    >
                        <View style={styles.pad}>
                            {isEmpty ? (
                                /* 목표를 아직 안 걸었을 때.
                                   한 줄로 둔다. 비어 있는 것을 세 줄로 말하면
                                   빈 자리가 채워진 자리보다 커진다. */
                                <Animated.View
                                    style={[styles.emptyRow, headStyle]}
                                >
                                    {/* 무엇을 정하는지 밝힌다. "목표" 만으로는
                                        거리인지 횟수인지 알 수 없어, 눌러 보기
                                        전까지는 무엇이 열릴지 짐작할 수 없다. */}
                                    <Typography variant="subhead3" color="white">
                                        이번 주에 달릴 거리를 정해 보세요
                                    </Typography>
                                    <ChevronIcon color={darkTheme.ui06} />
                                </Animated.View>
                            ) : (
                                <>
                                    <Animated.View
                                        style={[styles.head, headStyle]}
                                        pointerEvents={open ? "auto" : "none"}
                                    >
                                        {/* 이름 앞에 아이콘을 둔다. 위젯은
                                            제목줄 하나로 무엇에 대한 카드인지
                                            말해야 하는데, 글자만으로는 지도
                                            위에서 눈에 걸리지 않는다. */}
                                        <View style={styles.headLeft}>
                                            <FlagIcon
                                                width={14}
                                                height={14}
                                                color={
                                                    done
                                                        ? darkTheme.primary
                                                        : darkTheme.ui06
                                                }
                                            />
                                            <Typography
                                                variant="mini"
                                                color={done ? "primary" : "gray50"}
                                            >
                                                {done
                                                    ? "이번 주 목표를 달성했어요"
                                                    : "이번 주 목표"}
                                            </Typography>
                                        </View>

                                        <View style={styles.headRight}>
                                            {/* 남은 날은 달성한 뒤에는 말하지
                                                않는다. 다 한 사람에게 남은
                                                날은 재촉이 된다. */}
                                            {!done && (
                                                <Typography
                                                    variant="mini"
                                                    color="gray50"
                                                >
                                                    {daysLeft}일 남음
                                                </Typography>
                                            )}
                                            <Pressable
                                                onPress={() => toggle(false)}
                                                hitSlop={12}
                                                accessibilityRole="button"
                                                accessibilityLabel="목표 접기"
                                            >
                                                <CloseIcon
                                                    width={16}
                                                    height={16}
                                                    color={darkTheme.ui06}
                                                />
                                            </Pressable>
                                        </View>
                                    </Animated.View>

                                    {/* 달린 거리와 목표를 한 덩어리로 읽는다.
                                        예전에는 "0.0" 과 "/ 23 km" 가 한 줄에
                                        나란히 섰는데, 그러면 둘이 다른 값으로
                                        보여 눈이 두 번 멈춘다. 분수처럼 붙이고
                                        단위를 아래로 내리면 한 번에 읽힌다. */}
                                    <Animated.View
                                        style={[styles.body, bodyStyle]}
                                    >
                                        <View>
                                            <Typography
                                                variant="statValueCompact"
                                                color={done ? "primary" : "white"}
                                            >
                                                {isLoading
                                                    ? "--"
                                                    : `${distanceKm.toFixed(1)}/${targetKm}`}
                                            </Typography>
                                            <Typography
                                                variant="subhead3"
                                                color="gray50"
                                            >
                                                km
                                            </Typography>
                                        </View>

                                        <ProgressRing progress={progress} />
                                    </Animated.View>
                                </>
                            )}
                        </View>
                    </View>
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
        borderRadius: radius.base,
        boxShadow: floatingShadow,
        overflow: "hidden",
    },
    /** 누름 영역. 상자를 가득 채운다 */
    fill: {
        flex: 1,
    },
    card: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: radius.base,
        overflow: "hidden",
        /** 반투명 유리 면. 탭 바·셔플 버튼과 같은 흐림과 바탕색을 쓴다 */
        backgroundColor: floatingGlassSurface,
        /** 탭 바·셔플 버튼과 같은 얇은 테두리로 면의 끝을 잡는다 */
        borderWidth: 1,
        borderColor: floatingRim,
    },
    /**
     * 접힌 네모 한가운데.
     *
     * 흐름에 두지 않고 왼쪽 위에 붙박는다. 펼쳐지는 동안 카드가 커져도
     * 이 아이콘은 처음 있던 자리에 머물러야, 카드가 이 자리에서 자라
     * 나온 것으로 읽힌다.
     */
    folded: {
        position: "absolute",
        left: 0,
        top: 0,
        width: FOLDED,
        height: FOLDED,
        alignItems: "center",
        justifyContent: "center",
    },
    /** 펼친 내용의 사방 여백 */
    pad: {
        padding: spacing[16],
        gap: spacing[8],
    },
    head: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    headLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[6],
    },
    headRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[8],
    },
    /**
     * 숫자와 고리가 마주 본다.
     *
     * 밑선이 아니라 가운데로 맞춘다. 고리는 글자와 달리 밑선이 없어,
     * 밑선에 맞추면 둥근 아래쪽이 글자보다 내려가 떠 보인다.
     */
    body: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    emptyRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
});
