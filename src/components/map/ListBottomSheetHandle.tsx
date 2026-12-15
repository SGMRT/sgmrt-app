import { StyleSheet, View } from "react-native";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import {
    floatingHandleBand,
    floatingHandleBar,
} from "@/src/design-system/tokens/floating";

/**
 * 시트 위에 떠 있는 손잡이.
 *
 * gorhom 의 BottomSheetHandle 은 제 여백을 갖고 있어 띠의 높이를 정하기
 * 어려웠다. 막대 하나만 그리면 되는 자리라 직접 그린다.
 */
export const ListBottomSheetHandle = () => (
    <View style={styles.band}>
        <View style={styles.bar} />
    </View>
);

const styles = StyleSheet.create({
    band: {
        height: floatingHandleBand,
        alignItems: "center",
        justifyContent: "center",
    },
    bar: {
        width: floatingHandleBar.width,
        height: floatingHandleBar.height,
        borderRadius: radius.full,
        backgroundColor: darkTheme.ui07,
    },
});
