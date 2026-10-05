import { RedoIcon } from "@/assets/svgs/svgs";
import { core } from "@/src/design-system/tokens/colors";
import {
    floatingGlassBlur,
    floatingGlassSurface,
    floatingRim,
    floatingShadow,
} from "@/src/design-system/tokens/floating";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Typography } from "../display/Typography";

export const ShuffleButton = ({ onPress }: { onPress: () => void }) => {
    const pressedRef = useRef(false);
    const timeoutRef = useRef<number | null>(null);

    const handlePress = () => {
        if (pressedRef.current) return;
        pressedRef.current = true;
        // 던진 것이 손을 떠나는 순간의 느낌. 한 번 누름에 한 번만 울린다.
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
        timeoutRef.current = setTimeout(() => {
            pressedRef.current = false;
        }, 500);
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
        <View style={styles.shadow}>
            <Pressable onPress={handlePress}>
                <BlurView
                    intensity={floatingGlassBlur}
                    tint="dark"
                    style={styles.glass}
                >
                    <RedoIcon color={core.white} />
                    <Typography variant="subhead2" color="white">
                        코스 셔플
                    </Typography>
                </BlurView>
            </Pressable>
        </View>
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
        borderRadius: radius.full,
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
    glass: {
        paddingVertical: spacing[8],
        paddingHorizontal: spacing[20],
        borderRadius: radius.full,
        overflow: "hidden",
        backgroundColor: floatingGlassSurface,
        borderWidth: 1,
        borderColor: floatingRim,
        flexDirection: "row",
        gap: spacing[8],
        alignItems: "center",
    },
});
