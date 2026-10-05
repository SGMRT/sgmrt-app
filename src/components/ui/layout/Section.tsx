import { ChevronIcon } from "@/assets/svgs/svgs";
import { HintIcon } from "../display/HintIcon";
import { darkTheme } from "@/src/design-system/themes/dark";
import {
    StyleProp,
    StyleSheet,
    TouchableOpacity,
    View,
    ViewStyle,
} from "react-native";
import Animated, {
    LinearTransition,
    useReducedMotion,
} from "react-native-reanimated";
import { Typography, TypographyColor, TypographyVariant } from "../display/Typography";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { sectionPadding } from "@/src/design-system/tokens/layout";
import { Divider } from "@/src/design-system/atoms/Divider";
import { GlassEdge } from "@/src/design-system/atoms/GlassEdge";
import {
    duration as motionDuration,
    easing,
} from "@/src/design-system/tokens/motion";

interface SectionProps {
    children: React.ReactNode;
    containerStyle?: StyleProp<ViewStyle>;
    style?: StyleProp<ViewStyle>;
    title?: string;
    titleColor?: TypographyColor;
    titleVariant?: TypographyVariant;
    titleRightChildren?: React.ReactNode;
    shortcutTitle?: string;
    onClickInfo?: () => void;
    onPress?: () => void;
    centerTitle?: boolean;
    /**
     * 내용이 바뀌어 높이가 달라질 때 그 사이를 잇는다.
     *
     * 달력에서 달을 옮기면 줄이 다섯에서 여섯으로 늘고, 카드가 한 프레임에
     * 폭 커진다. 그러면 바뀐 것이 "줄 하나가 늘었다" 가 아니라 "카드가
     * 다른 것으로 갈렸다" 로 읽힌다. 높이를 이어 주면 늘어난 자리가 보인다.
     *
     * 기본값이 꺼짐인 것은 목록 때문이다. FlatList 는 화면 밖으로 나간 줄을
     * 다시 써서 다른 내용을 담는데, 그때도 높이는 "바뀐" 것이라 애니메이션이
     * 걸린다. 스크롤하는 내내 카드들이 저 혼자 늘었다 줄게 된다.
     * 목록 밖에서, 높이가 실제로 바뀌는 자리에만 켠다.
     */
    animateHeight?: boolean;
    /**
     * 가장자리에 빛이 흐르는 1px 선을 두른다.
     *
     * 기본값은 꺼짐이다. 카드가 여럿 쌓인 화면에서 모두 켜면 선이 줄줄이
     * 늘어서 카드보다 테두리가 먼저 눈에 들어온다. 한 화면에서 카드가
     * 같은 격으로 나란히 설 때, 그 묶음에만 켠다.
     */
    glassEdge?: boolean;
}

export default function Section({
    children,
    containerStyle,
    style,
    title,
    titleColor = "gray40",
    titleVariant = "subhead1",
    titleRightChildren,
    shortcutTitle,
    onClickInfo,
    onPress,
    centerTitle = false,
    animateHeight = false,
    glassEdge = false,
}: SectionProps) {
    const reduceMotion = useReducedMotion();

    return (
        <Animated.View
            layout={
                animateHeight && !reduceMotion
                    ? LinearTransition.duration(motionDuration.normal).easing(
                          easing.inOut,
                      )
                    : undefined
            }
            style={[styles.container, title ? styles.titled : null, containerStyle]}
        >
            {/* 가장자리의 빛. 선만 그리므로 뒤에 깔린 것을 지우지 않는다. */}
            {glassEdge && <GlassEdge radius={radius.base} />}
            {title && (
                <View style={styles.titleContainer}>
                    <View style={styles.title}>
                        <View style={styles.titleLeft}>
                            <Typography
                                variant={titleVariant}
                                color={titleColor}
                                style={centerTitle && styles.centerTitle}
                            >
                                {title}
                            </Typography>
                            {onClickInfo && (
                                <TouchableOpacity onPress={onClickInfo}>
                                    <HintIcon />
                                </TouchableOpacity>
                            )}
                        </View>
                        {titleRightChildren}
                        {shortcutTitle && (
                            <TouchableOpacity
                                onPress={onPress}
                                style={styles.shortcutTitle}
                            >
                                <Typography variant="caption1" color="gray40">
                                    {shortcutTitle}
                                </Typography>
                                <ChevronIcon color={darkTheme.ui07} />
                            </TouchableOpacity>
                        )}
                    </View>
                    <Divider direction="horizontal" />
                </View>
            )}
            <View style={[styles.content, style]}>{children}</View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    // 여백은 다른 섹션과 같이 덩어리가 갖는다.
    // 제목과 내용 사이도 여기서 정해, 여백과 간격이 늘 같이 움직이게 한다.
    container: {
        backgroundColor: darkTheme.ui01,
        padding: sectionPadding,
        /**
         * 제목 덩어리와 내용 사이.
         *
         * 사방 여백과 같은 20 이었는데, 제목 아래에는 구분선이 붙어 있어
         * 선과 내용이 20 만으로는 붙어 보였다. 선은 면보다 얇아도
         * 경계로 읽히므로 제 아래에 더 넓은 자리를 요구한다.
         *
         * 28 은 반대로 넓었다. 24 면 사방 여백(20)보다 한 칸 넓어
         * 선 아래가 열리면서도 카드 안에서 겉돌지 않는다.
         */
        gap: spacing[24],
        borderRadius: radius.base,
    },

    /**
     * 제목이 있을 때만 위쪽을 깎는다.
     *
     * 글자는 제 글자 크기보다 큰 줄 높이를 갖는다. 제목에 쓰는
     * subhead1 은 18/27, headline 은 20/30 이라 글자 위에 보이지 않는
     * 여백이 4~5 씩 깔린다. 그래서 padding 을 20 으로 두어도 눈에는
     * 25 안팎으로 읽혔고 아래쪽 20 과 짝이 맞지 않았다.
     * 그 줄 높이 몫만큼 미리 뺀다. 기하학적으로는 16 이지만 눈에는 20 이다.
     *
     * 제목이 없으면 깎을 줄 높이도 없다. 보정을 그대로 두면
     * 위만 16 이고 나머지 세 변이 20 이라 사방이 어긋난다.
     */
    titled: {
        paddingTop: sectionPadding - 4,
    },
    // 줄 사이도 사방 여백과 같은 값이다.
    //
    // 부르는 쪽이 저마다 적고 있었고 16 과 20 이 섞여 있었다.
    // 16 인 섹션은 줄 사이가 가장자리 여백보다 좁아 내용이 다닥다닥 붙어 보였다.
    // 기본값을 여기서 주고, 정말 다른 값이 필요한 곳만 style 로 덮어쓴다.
    content: {
        gap: sectionPadding,
    },
    /**
     * 제목과 그 아래 밑줄 사이.
     *
     * 선은 제목에 딸린 것이라 내용(28)보다는 가깝게 둔다.
     * 다만 8 은 너무 바짝 붙어 제목이 선에 눌려 보였다.
     * 글자 아래에도 줄 높이 몫이 7 가까이 깔려 있어, 기하학적으로 12 면
     * 눈에는 19 쯤으로 읽혀 제목 위쪽(20)과 짝이 맞는다.
     */
    titleContainer: {
        gap: spacing[12],
    },
    title: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    titleLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[6],
    },
    shortcutTitle: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[4],
    },
    centerTitle: {
        textAlign: "center",
        width: "100%",
    },
});
