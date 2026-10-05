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
    const renderBackdrop = useCallback(
        (props: any) => (
            <BottomSheetBackdrop
                {...props}
                appearsOnIndex={0}
                disappearsOnIndex={-1}
                pressBehavior="close"
                opacity={backdropOpacity}
                style={{ marginBottom: bottom }}
            />
        ),
        [bottom, backdropOpacity]
    );
    return (
        <>
            <BottomSheetModal
                ref={bottomSheetRef}
                bottomInset={bottomInset ?? bottom}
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
    container: {
        flex: 1,
        backgroundColor: darkTheme.uiBackground,
        borderTopStartRadius: radius["2xl"],
        borderTopEndRadius: radius["2xl"],
    },
    handle: {
        paddingTop: spacing[8],
        paddingBottom: 20,
    },
    handleIndicator: {
        backgroundColor: darkTheme.ui07,
        width: 50,
        height: 5,
        borderRadius: radius.full,
    },
});
