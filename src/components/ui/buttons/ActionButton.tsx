import { PlayIcon } from "@/assets/svgs/svgs";
import { useGlobalStyles } from "@/src/theme/useGlobalStyles";
import { BlurView } from "expo-blur";
import {
    Pressable,
    StyleProp,
    StyleSheet,
    ViewStyle,
} from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { Typography } from "../display/Typography";
import { RunSurface } from "@/src/design-system/atoms/RunSurface";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { duration, easing, pressScale } from "@/src/design-system/tokens/motion";
import {
    runGradientGlow,
    runGradientPressTint,
} from "@/src/design-system/tokens/gradient";

type ActionButtonProps =
    | {
          type: "text";
          text: string;
          style?: StyleProp<ViewStyle>;
          postion?: "bottom-left";
          onPress?: () => void;
      }
    | {
          type: "active";
          text?: never;
          style?: StyleProp<ViewStyle>;
          postion?: "bottom-left";
          onPress?: () => void;
      }
    | {
          type: "inactive";
          text?: never;
          style?: StyleProp<ViewStyle>;
          postion?: "bottom-left";
          onPress?: () => void;
      };

export const ActionButton = ({
    type,
    text,
    style,
    postion,
    onPress,
}: ActionButtonProps) => {
    const isText = type === "text";
    const globalStyles = useGlobalStyles();

    const reduceMotion = useReducedMotion();
    const pressTint = useSharedValue(0);
    const pressTintStyle = useAnimatedStyle(() => ({ opacity: pressTint.value }));

    // 이 버튼은 그동안 눌러도 아무 표시가 없었다. 앱에서 가장 중요한 조작인데
    // 손끝에 돌아오는 것이 없으면 눌린 것인지 앱이 멈춘 것인지 알 수 없다.
    // 크기는 디자인 시스템이 넓은 면에 쓰는 0.96 이고, 색은 그와 별개로
    // 늘 바뀐다. 움직임을 줄인 기기에서는 크기만 멈춘다.
    const scale = useSharedValue(1);
    const scaleStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const press = (down: boolean) => {
        if (!isText) return;
        pressTint.value = withTiming(down ? runGradientPressTint : 0, {
            duration: duration.press,
            easing: easing.out,
        });
        if (reduceMotion) return;
        scale.value = withTiming(down ? pressScale.wide : 1, {
            duration: duration.fast,
        });
    };

    return (
        <Animated.View
            style={[
                styles.container,
                styles.sharedRadius,
                isText ? styles.textButtonSize : styles.iconButtonSize,
                // 빛은 상자 바깥으로 번지므로 자르지 않는 바깥 뷰가 맡는다
                isText && { boxShadow: runGradientGlow },
                type === "inactive" && { overflow: "hidden" },
                style,
                postion === "bottom-left" && globalStyles.bottomLeft,
                isText && scaleStyle,
            ]}
        >
            <BlurView
                intensity={type === "inactive" ? 8 : 0}
                style={[StyleSheet.absoluteFill, styles.sharedRadius]}
            />

            <Pressable
                onPress={onPress}
                onPressIn={() => press(true)}
                onPressOut={() => press(false)}
                style={[
                    styles.content,
                    styles.sharedRadius,
                    isText
                        ? { paddingHorizontal: spacing[28] }
                        : type === "active"
                        ? {
                              backgroundColor: darkTheme.primary,
                              boxShadow:
                                  "0px 0px 14px 0px rgba(226, 255, 0, 0.2)",
                          }
                        : {
                              backgroundColor: "rgba(17,17,17,0.35)",
                              borderWidth: 1,
                              borderColor: darkTheme.ui02,
                              boxShadow: "0px 2px 6px 0px rgba(0, 0, 0, 0.15)",
                          },
                ]}
                hitSlop={8}
            >
                {/* 러닝을 시작하는 버튼이라 면이 흐른다.
                    코스 시트의 "고스트와 러닝" 과 같은 면을 쓴다. */}
                {isText && (
                    <RunSurface
                        radius={RADIUS}
                        pressTintStyle={pressTintStyle}
                    />
                )}
                {isText ? (
                    <Typography variant="subhead2" color="black">
                        {text}
                    </Typography>
                ) : (
                    <PlayIcon
                        color={
                            type === "active" ? darkTheme.uiBackground : darkTheme.ui07
                        }
                    />
                )}
            </Pressable>
        </Animated.View>
    );
};

const RADIUS = 16;
const HEIGHT = 54;

const styles = StyleSheet.create({
    container: {
        position: "relative",
    },
    sharedRadius: {
        borderRadius: RADIUS,
    },
    textButtonSize: {
        height: HEIGHT,
    },
    iconButtonSize: {
        width: HEIGHT,
        height: HEIGHT,
    },
    content: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },
});
