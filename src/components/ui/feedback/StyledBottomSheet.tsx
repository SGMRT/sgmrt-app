import BottomSheet, {
    BottomSheetBackdrop,
    BottomSheetModal,
    BottomSheetProps,
} from "@gorhom/bottom-sheet";
import { useCallback } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import {
    floatingHandleBand,
    floatingHandleGap,
    floatingHandleBar,
    floatingRim,
} from "@/src/design-system/tokens/floating";

interface StyledBottomSheetProps extends BottomSheetProps {
    ref?: React.RefObject<BottomSheetModal | null>;
    backdropOpacity?: number;
    backdrop?: boolean;
}

export default function StyledBottomSheet({
    children,
    backgroundStyle,
    bottomInset,
    handleStyle,
    handleIndicatorStyle,
    snapPoints = [15],
    index = 1,
    animatedPosition,
    topInset,
    ref,
    backdropOpacity = 0.4,
    backdrop = false,
    enableDynamicSizing,
    enablePanDownToClose,
    onChange,
    ...props
}: StyledBottomSheetProps) {
    const { bottom } = useSafeAreaInsets();
    const sheetBottom = bottomInset ?? bottom + 56;
    /**
     * 딤드는 시트가 멈추는 자리에서 함께 끝난다.
     *
     * 세이프에어리어(34)까지만 비켜 있었다. 시트는 `bottomInset` 에서
     * 멈추는데 딤드는 그보다 아래까지 내려가, 그 사이에 서 있는 탭 바가
     * 덮였다. 화면에서 재어 보니 시작 버튼이 (226,255,1) 에서
     * (136,153,1) 로 떨어져, 라임이 탁한 올리브색으로 보였다.
     *
     * 시트가 자리를 비켜 준 것은 탭 바를 가리지 않겠다는 뜻이다.
     * 딤드도 같은 선에서 멈춰야 그 뜻이 지켜진다.
     */
    const renderBackdrop = useCallback(
        (props: any) => (
            <BottomSheetBackdrop
                {...props}
                appearsOnIndex={0}
                disappearsOnIndex={-1}
                pressBehavior="close"
                opacity={backdropOpacity}
                style={{ marginBottom: sheetBottom }}
            />
        ),
        [sheetBottom, backdropOpacity]
    );
    return (
        <BottomSheet
            backdropComponent={backdrop ? renderBackdrop : undefined}
            ref={ref}
            style={styles.floating}
            backgroundStyle={backgroundStyle ?? styles.container}
            bottomInset={sheetBottom}
            handleStyle={handleStyle ?? styles.handle}
            handleIndicatorStyle={
                handleIndicatorStyle ?? styles.handleIndicator
            }
            handleComponent={props.handleComponent}
            snapPoints={snapPoints}
            index={index}
            animatedPosition={animatedPosition}
            /* 받아만 두고 넘기지 않던 값이다. 그래서 시트 위에 비켜 둘 자리를
               넘겨도 아무 일이 없었고, 부르는 쪽은 퍼센트로 높이를 어림해야 했다. */
            topInset={topInset}
            /**
             * 내용이 아니라 snapPoints 가 시트 높이를 정한다.
             *
             * gorhom 의 기본값은 내용 크기로 시트를 재는 쪽이다. 그 모드에서는
             * 내용 쪽이 주인이라 아래 `clip` 의 `flex: 1` 이 먹지 않고,
             * 내용이 시트보다 길면 둥근 바닥 위로 그대로 넘쳐 그려진다.
             * 실제로 시트 바닥(114)에 찍히는 색이 시트 면도 테두리도 아닌
             * 안쪽 카드 색이었다.
             */
            enableDynamicSizing={enableDynamicSizing ?? false}
            enablePanDownToClose={enablePanDownToClose}
            onChange={onChange}
        >
            {/* 내용이 시트 높이를 채운다.
                `BottomSheetView` 는 제 내용 크기로 서는 뷰라, 그 안에 `flex: 1`
                을 줘도 늘어날 자리가 없다. 그래서 아래 여백이 내용 **밑**으로
                밀려 화면 밖에 놓였고, 목록이 탭 바를 가로질러 잘렸다.
                시트가 정한 높이를 그대로 받으려면 보통 뷰라야 한다. */}
            <View style={styles.fill}>{children}</View>
        </BottomSheet>
    );
}

const styles = StyleSheet.create({
    /**
     * 시트가 화면에서 떨어져 선다.
     *
     * 탭 바가 떠 있는 알약이 되면서, 그 위에 올라오는 시트만 화면 가장자리에
     * 붙어 있으면 아래쪽에 규칙이 둘이 된다. 좌우를 알약과 같은 16 으로 떼면
     * 두 면의 세로줄이 맞고, 그 사이로 지도가 이어져 보인다.
     *
     * 그림자는 자르지 않는 이 바깥 뷰가 맡는다.
     */
    floating: {
        /**
         * 내용을 시트의 둥근 틀 안에서 자른다.
         *
         * 이 시트의 목록은 접힌 높이보다 길다. 길어야 펼쳤을 때 자리를 채우고,
         * 접혔을 때는 잘려야 한다. 자르지 않으면 목록이 시트 바닥의 모서리 위로
         * 그대로 그려져 카드의 아래 끝이 지워진다. 실제로 시트 바닥(114)에
         * 찍히는 색이 시트 면도 테두리도 아닌 안쪽 카드 색이었다.
         *
         * 그림자는 포기한다. iOS 에서 overflow: hidden 은 그림자까지 잘라내는데,
         * 자르는 일과 그림자를 한 뷰가 겸할 수 없고 그 사이에 뷰를 끼울 자리가
         * 없다. 카드의 끝은 테두리가 말한다. 어두운 화면에서는 어차피
         * 그림자보다 테두리가 먼저 보인다.
         */
        borderRadius: radius["2xl"],
        overflow: "hidden",
    },
    /**
     * 네 모서리가 모두 둥글다.
     *
     * 위만 둥근 것은 화면 바닥에서 올라오는 면의 모양이다. 떠 있는 면은
     * 아래도 가장자리를 가지므로 네 변이 같아야 한 장의 카드로 읽힌다.
     *
     * 예전에는 `borderWidth: 1` 에 `borderTopColor` 만 적혀 있었다.
     * 나머지 세 변은 색을 받지 못해 기본값(검정)으로 그려졌고,
     * 어두운 화면에서 안 보였을 뿐 선은 내내 있었다. 네 변에 같은 색을 준다.
     */
    container: {
        borderWidth: 1,
        borderColor: floatingRim,
        borderRadius: radius["2xl"],
        flex: 1,
        backgroundColor: darkTheme.uiBackground,
    },
    fill: {
        flex: 1,
    },
    bottomSheetContent: {
        paddingVertical: spacing[28],
    },
    // 손잡이가 놓이는 띠. 면이 내려온 높이와 같아야 막대가 그 한가운데에 선다
    handle: {
        height: floatingHandleBand + floatingHandleGap,
        paddingTop: (floatingHandleBand - floatingHandleBar.height) / 2,
        paddingBottom: 0,
    },
    handleIndicator: {
        backgroundColor: darkTheme.ui07,
        width: floatingHandleBar.width,
        height: floatingHandleBar.height,
        borderRadius: radius.full,
    },
});
