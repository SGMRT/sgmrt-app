import { BottomModal, Typography } from "@/src/components/ui";
import { Telemetry } from "@/src/apis/types/run";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { StyleSheet, View } from "react-native";
import { SharedValue } from "react-native-reanimated";
import StyledChart, { ChartEmpty } from "@/src/components/chart/StyledChart";
import { screenGutter, sectionPadding } from "@/src/design-system/tokens/layout";
import { hasAltitude } from "@/src/components/chart/hasAltitude";

/**
 * 기록의 그래프를 모아 보여 주는 시트.
 *
 * 예전에는 결과 화면 가운데에 그래프가 한 칸 있고, 세그먼트로 페이스와 고도를
 * 번갈아 바꿨다. 그러면 달리고 나서 가장 먼저 보고 싶은 거리와 수치가
 * 그래프에 밀려 아래로 내려가고, 둘 중 하나는 늘 숨어 있었다.
 *
 * 그래프는 자세히 들여다보는 것이라 따로 연다. 열고 나면 번갈아 볼 까닭이
 * 없으므로 세로로 쌓아 한 번에 내려 읽게 한다.
 */
interface RunChartSheetProps {
    sheetRef: React.RefObject<BottomSheetModal | null>;
    telemetries: Telemetry[];
    isChartActive: SharedValue<boolean>;
    chartPointIndex: SharedValue<number>;
    bottomInset: number;
    onPointTrack?: () => void;
}

export const RunChartSheet = ({
    sheetRef,
    telemetries,
    isChartActive,
    chartPointIndex,
    bottomInset,
    onPointTrack,
}: RunChartSheetProps) => {
    const onPointChange = (payload: { isActive: boolean; index: number }) => {
        onPointTrack?.();
        isChartActive.value = payload.isActive;
        chartPointIndex.value = payload.index;
    };

    return (
        <BottomModal
            bottomSheetRef={sheetRef}
            snapPoints={["85%"]}
            bottomInset={bottomInset}
        >
            <View style={styles.content}>
                <Typography variant="sectionhead" color="white">
                    기록 자세히 보기
                </Typography>

                <StyledChart
                    label="페이스"
                    data={telemetries}
                    xKey="dist"
                    yKeys={["pace"]}
                    invertYAxis
                    showToolTip
                    onPointChange={onPointChange}
                />

                {hasAltitude(telemetries) ? (
                    <StyledChart
                        label="고도"
                        data={telemetries}
                        xKey="dist"
                        yKeys={["alt"]}
                        showToolTip
                        onPointChange={onPointChange}
                    />
                ) : (
                    <ChartEmpty
                        label="고도"
                        message="고도가 기록되지 않았어요"
                    />
                )}
            </View>
        </BottomModal>
    );
};

const styles = StyleSheet.create({
    content: {
        gap: sectionPadding,
        marginHorizontal: screenGutter,
        marginBottom: sectionPadding,
    },
});
