import { core } from "@/src/design-system/tokens/colors";
import { darkTheme } from "@/src/design-system/themes/dark";
import {
    floatingGlassBlur,
    floatingGlassSurface,
    floatingRim,
    floatingShadow,
} from "@/src/design-system/tokens/floating";
import { duration, pressScale, shuffleSpin } from "@/src/design-system/tokens/motion";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { SparkleIcon, type SparkleIconHandle } from "../display/SparkleIcon";
import { Typography } from "../display/Typography";

export const ShuffleButton = ({ onPress }: { onPress: () => void }) => {
    const pressedRef = useRef(false);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sparkRef = useRef<SparkleIconHandle>(null);

    /* 누르는 동안 줄어든다. 여기에는 진동밖에 없어서, 소리를 끄고 쓰는
       사람이나 진동이 약한 기기에서는 눌렸는지 알 길이 없었다. 움직임은
       유일한 피드백이 되어서는 안 되지만, 유일한 피드백이 진동인 것도
       같은 문제다. 값은 넓은 면에 쓰는 것(0.96)을 따른다. */
    const reduceMotion = useReducedMotion();
    const scale = useSharedValue(1);
    const pressStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const press = (down: boolean) => {
        if (reduceMotion) return;
        scale.value = withTiming(down ? pressScale.wide : 1, {
            duration: duration.press,
        });
    };

    const handlePress = () => {
        if (pressedRef.current) return;
        pressedRef.current = true;
        // 던진 것이 손을 떠나는 순간의 느낌. 한 번 누름에 한 번만 울린다.
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        sparkRef.current?.spin();
        onPress();
        /* 잠그는 시간은 아이콘이 도는 시간과 같다. 도는 중에 다시
           눌리면 한 바퀴가 처음부터 다시 시작돼 튕긴 것처럼 보인다. */
        timeoutRef.current = setTimeout(() => {
            pressedRef.current = false;
        }, shuffleSpin);
    };

    useEffect(() => {
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
        };
    }, []);

    return (
        /* 그림자와 유리를 두 겹으로 나눈다.
           iOS 에서 `overflow: hidden` 은 그림자까지 함께 잘라내므로,
           블러를 둥글게 자르는 일과 그림자를 드리우는 일을 한 뷰가
           겸할 수 없다. 탭 바 알약과 목표 카드가 같은 모양을 하고 있다. */
        <Animated.View style={[styles.shadow, pressStyle]}>
            <Pressable
                onPress={handlePress}
                onPressIn={() => press(true)}
                onPressOut={() => press(false)}
                accessibilityRole="button"
                accessibilityLabel="코스 셔플"
            >
                <BlurView
                    intensity={floatingGlassBlur}
                    tint="dark"
                    style={styles.glass}
                >
                    <SparkleIcon
                        ref={sparkRef}
                        size={20}
                        color={core.white}
                        accent={darkTheme.primary}
                    />
                    <Typography variant="subhead2" color="white">
                        코스 셔플
                    </Typography>
                </BlurView>
            </Pressable>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    /**
     * 위 여백은 갖지 않는다.
     *
     * 지도 위 윗줄에 선 것들(목표 카드·공지·이 버튼) 사이는 그 줄을
     * 담는 쪽이 `floatingGap` 으로 한 번에 준다. 이 버튼이 제 몫을 또
     * 가지고 있어 바로 위 카드와의 사이가 8 이 아니라 17 로 벌어졌고,
     * 줄 안에서 이 버튼만 혼자 멀리 떨어져 보였다.
     */
    shadow: {
        alignSelf: "center",
        borderRadius: radius.base,
        boxShadow: floatingShadow,
    },
    /**
     * 지도 위에 떠 있는 것들과 같은 유리다.
     *
     * 한때 불투명한 회색(`rgba(92,92,92,0.8)`)을 깔았다. 같은 줄에 선
     * 목표 카드와 공지는 뒤가 비치는 유리인데 이것만 면이라, 지도 위에
     * 올라온 것 셋 가운데 하나만 다른 재질로 보였다. 재질이 다르면
     * 떨어뜨려 놓은 것이 아니라 다른 앱에서 온 것처럼 읽힌다.
     */
    /**
     * 반짝임 옆에 글자를 단다.
     *
     * 반짝임만으로는 "코스를 다시 뽑는다" 는 뜻이 읽히지 않아 글자를
     * 더했다. 반짝임은 누를 때 도는 움직임을 맡는다.
     *
     * 모서리는 `radius.full`(원)이 아니라 `radius.base`다. 원으로 두면
     * 탭 바 한가운데의 시작 버튼과 모양이 겹쳐, 바로 위아래에 선 둘이
     * 같은 일을 하는 것처럼 보인다.
     */
    glass: {
        /* 반짝임은 제 캔버스 안쪽에 여백을 두고 그려져, 좌우를 같은
           값으로 주면 왼쪽이 더 넓어 보인다. 그만큼 왼쪽을 덜어 낸다. */
        paddingLeft: spacing[12],
        paddingRight: spacing[16],
        paddingVertical: spacing[12],
        borderRadius: radius.base,
        overflow: "hidden",
        backgroundColor: floatingGlassSurface,
        borderWidth: 1,
        borderColor: floatingRim,
        flexDirection: "row",
        gap: spacing[8],
        alignItems: "center",
        justifyContent: "center",
    },
});
