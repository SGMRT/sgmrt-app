import { Telemetry } from "@/src/apis/types/run";
import {
    calculateCenter,
    calculateZoomLevelFromSize,
    convertTelemetriesToCourse,
} from "@/src/utils/mapUtils";
import { getFormattedPace, getRunTime } from "@/src/utils/runUtils";
import { MarkerView } from "@rnmapbox/maps";
import { Link } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Dimensions, StyleSheet, View } from "react-native";
import { runAfterInteractions } from "@/src/utils/runAfterInteractions";
import { SharedValue, runOnJS, useDerivedValue } from "react-native-reanimated";
import CourseLayer from "../map/CourseLayer";
import MapViewWrapper from "../map/MapViewWrapper";
import { Typography } from "@/src/components/ui";
import { radius } from "@/src/design-system/tokens/radius";
import { screenGutter } from "@/src/design-system/tokens/layout";
import { darkTheme } from "@/src/design-system/themes/dark";
import { core } from "@/src/design-system/tokens/colors";
import { spacing } from "@/src/design-system/tokens/spacing";
import { Divider } from "@/src/design-system/atoms/Divider";

interface ResultCourseMapProps {
    telemetries: Telemetry[];
    isActive?: boolean;
    isChartActive?: SharedValue<boolean>;
    chartPointIndex?: SharedValue<number>;
    yKey?: "pace" | "alt";
    onReady?: () => void;
    logoPosition?: any;
    attributionPosition?: any;
    borderRadius?: number;
    width?: number;
    height?: number;
}

/**
 * 지도를 담는 카드.
 *
 * 지도 모서리(md 8)와 이 안쪽 여백(4)을 더해 바깥 모서리 base(12)가 된다.
 * 두 값을 화면마다 따로 적으면 한쪽만 고쳐져 카드 모서리가 지도 모서리
 * 밖으로 삐져나온다. 실제로 그렇게 어긋나 있었다.
 * 모서리를 정하는 이 파일에서 카드 여백도 같이 정한다.
 */
export const mapCardStyle = {
    borderRadius: radius.base,
    padding: spacing[4],
    backgroundColor: darkTheme.ui01,
    alignItems: "center",
} as const;

export default function ResultCourseMap({
    telemetries,
    isActive = true,
    isChartActive,
    chartPointIndex,
    yKey = "pace",
    onReady,
    logoPosition = { bottom: 10, left: 10 },
    attributionPosition = { bottom: 10, right: 10 },
    // 카드 안에 놓인 썸네일이다. 카드(12)보다 한 단계 안쪽이라 md 를 쓴다.
    // 예전 기본값은 20 이라 카드보다 안쪽이 더 둥글었고,
    // 카드 모서리가 지도 모서리 바깥으로 삐져나와 보였다.
    borderRadius = radius.md,
    // 화면 가장자리 여백과 카드 안쪽 여백을 뺀 폭.
    // 예전에는 34 라고 적혀 있어 무엇을 뺀 값인지 알 수 없었다.
    width = Dimensions.get("window").width - screenGutter * 2 - spacing[8],
    height = 260,
}: ResultCourseMapProps) {
    const [active, setActive] = useState(false);
    const [index, setIndex] = useState<number>(0);

    const readyRef = useRef<boolean>(false);

    const handleFullyRendered = () => {
        runAfterInteractions(() => {
            if (!readyRef.current) {
                readyRef.current = true;
                if (onReady) {
                    onReady();
                }
            }
        });
    };

    useDerivedValue(() => {
        runOnJS(setActive)(isChartActive?.value ?? false);
        runOnJS(setIndex)(chartPointIndex?.value ?? 0);
    });

    const markerCoordinate = useMemo(() => {
        if (!active) return null;
        if (!telemetries || telemetries.length === 0) return null;
        const safeIndex = Math.min(Math.max(index, 0), telemetries.length - 1);
        const t = telemetries[safeIndex];
        if (!t) return null;
        return [t.lng, t.lat] as [number, number];
    }, [active, index, telemetries]);

    const center = useMemo(
        () =>
            calculateCenter(
                telemetries.map((telemetry) => ({
                    lat: telemetry.lat,
                    lng: telemetry.lng,
                }))
            ),
        [telemetries]
    );

    if (telemetries.length === 0) return null;

    return (
        <View style={[styles.mapContainer, { borderRadius, width, height }]}>
            <MapViewWrapper
                controlEnabled={false}
                showPuck={false}
                center={center}
                zoom={calculateZoomLevelFromSize(
                    center.size,
                    center.latitude,
                    height
                )}
                logoEnabled={true}
                logoPosition={logoPosition}
                attributionEnabled={false}
                onRegionDidChange={handleFullyRendered}
            >
                <CourseLayer
                    course={convertTelemetriesToCourse(telemetries ?? [])}
                    isActive={active ? false : isActive}
                    onClickCourse={() => {}}
                />
                {markerCoordinate && (
                    <>
                        <MarkerView
                            id="chart-point-marker"
                            coordinate={markerCoordinate}
                            anchor={{ x: 0.5, y: 1.0 }}
                        >
                            <View style={styles.chartMarkerTextContainer}>
                                <Typography variant="caption1" color="gray20">
                                    {getRunTime(
                                        Math.floor(
                                            telemetries[index].timeStamp / 1000
                                        ),
                                        "HH:MM:SS"
                                    )}
                                </Typography>
                                <Divider />
                                <Typography variant="caption1" color="gray20">
                                    {yKey === "pace"
                                        ? getFormattedPace(
                                              telemetries[index].pace
                                          )
                                        : Math.round(telemetries[index].alt) +
                                          "m"}
                                </Typography>
                            </View>
                        </MarkerView>
                        <MarkerView
                            id="chart-point-marker"
                            coordinate={markerCoordinate}
                            anchor={{ x: 0.5, y: 0.5 }}
                        >
                            <View style={styles.chartMarker} />
                        </MarkerView>
                    </>
                )}
            </MapViewWrapper>
            <Typography
                variant="caption1"
                color="gray40"
                style={[styles.attribution, attributionPosition]}
            >
                <Link href="https://www.mapbox.com/">© Mapbox</Link>{" "}
                <Link href="https://www.openstreetmap.org/copyright">
                    © OpenStreetMap
                </Link>
            </Typography>
        </View>
    );
}

const styles = StyleSheet.create({
    mapContainer: {
        height: 260,
        overflow: "hidden",
        width: "100%",
    },
    chartMarkerContainer: {
        gap: 6,
        alignItems: "center",
    },
    chartMarkerTextContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: "rgba(63, 63, 63, 0.8)",
        borderRadius: radius.md,
        paddingVertical: 6,
        paddingHorizontal: 12,
        marginBottom: spacing[8],
    },
    chartMarker: {
        width: 8,
        height: 8,
        borderRadius: radius.full,
        backgroundColor: darkTheme.primary,
        borderColor: core.white,
    },
    attribution: {
        position: "absolute",
    },
});
