import {
    BottomSheetBackdrop,
    BottomSheetModal,
    BottomSheetView,
} from "@gorhom/bottom-sheet";
import { useCallback } from "react";
import { Dimensions, StyleProp, StyleSheet, ViewStyle } from "react-native";
import { SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import {
    floatingGap,
    floatingHandleBand,
    floatingHandleBar,
    floatingRim,
    floatingShadow,
} from "@/src/design-system/tokens/floating";

interface BottomModalProps {
    bottomSheetRef?: React.RefObject<BottomSheetModal | null>;
    canClose?: boolean;
    heightVal?: SharedValue<number>;
    children: React.ReactNode;
    handleStyle?: StyleProp<ViewStyle>;
    snapPoints?: string[];
    index?: number;
    bottomInset?: number;
    onDismiss?: () => void;
    /** 열림·닫힘을 바깥에 알린다. -1 이면 닫힌 상태다. */
    onChange?: (index: number) => void;
    backdrop?: boolean;
    backdropOpacity?: number;
}

export default function BottomModal({
    bottomSheetRef,
    canClose = true,
    heightVal,
    children,
    handleStyle,
    snapPoints,
    index,
    bottomInset,
    onDismiss,
    onChange,
    backdrop = true,
    backdropOpacity = 0.4,
}: BottomModalProps) {
    const { bottom } = useSafeAreaInsets();
    const sheetBottom = bottomInset ?? bottom + floatingGap;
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
        <>
            <BottomSheetModal
                ref={bottomSheetRef}
                style={styles.floating}
                bottomInset={sheetBottom}
                enablePanDownToClose={canClose}
                backgroundStyle={styles.container}
                handleStyle={[styles.handle, handleStyle]}
                handleIndicatorStyle={styles.handleIndicator}
                animatedPosition={heightVal ?? undefined}
                snapPoints={snapPoints}
                index={index}
                onDismiss={onDismiss}
                onChange={onChange}
                maxDynamicContentSize={Dimensions.get("window").height - 250}
                keyboardBehavior="interactive"
                backdropComponent={backdrop ? renderBackdrop : undefined}
            >
                <BottomSheetView
                    style={{
                        justifyContent: "center",
                    }}
                >
                    {children}
                </BottomSheetView>
            </BottomSheetModal>
        </>
    );
}

const styles = StyleSheet.create({
    /**
     * 시트는 화면 폭을 꽉 채운다.
     *
     * 한때 좌우를 알약과 같은 16 으로 뗐었다. 떠 있는 알약과 규칙을 맞추려던
     * 것인데, 시트 안의 내용이 제 가장자리 여백(16)을 또 가지고 있어
     * 글자가 양쪽에서 32 씩 밀려 들어왔다. 코스 이름이 두 줄로 접히고
     * 화살표가 줄 밖으로 밀려난 것이 그 때문이다.
     *
     * 폭을 채우면 내용이 쓰는 자리가 넓어지고, 떠 있다는 것은 아래쪽이
     * 탭 바 위에서 멈추는 것과 둥근 모서리가 말한다.
     */
    floating: {
        boxShadow: floatingShadow,
    },
    /**
     * 네 모서리가 모두 둥글다.
     *
     * 위만 둥근 것은 화면 바닥에서 올라오는 면의 모양이다.
     * 떠 있는 면은 아래도 가장자리를 가지므로 네 변이 같아야 한 장으로 읽힌다.
     */
    container: {
        flex: 1,
        backgroundColor: darkTheme.uiBackground,
        borderWidth: 1,
        borderColor: floatingRim,
        borderRadius: radius["2xl"],
    },
    /**
     * 손잡이가 놓이는 띠.
     *
     * 손잡이는 시트 **안**, 면 위에 그린다. 한때 면을 이 높이만큼 내려
     * 손잡이가 시트 밖에 뜨게 했는데, 그러면 시트 윗선과 손잡이 사이가 비어
     * 손잡이가 어느 시트의 것인지 흐려지고 올라올 때 저 혼자 떠다닌다.
     * `StyledBottomSheet` 는 이미 고쳤고 이쪽만 남아 있었다.
     */
    handle: {
        height: floatingHandleBand,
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
