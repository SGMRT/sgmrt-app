import { getCourse } from "@/src/apis";
import { Header, Section, StatRow } from "@/src/components/ui";
import BottomAgreementButton from "@/src/components/sign/BottomAgreementButton";
import { interpolateTelemetries } from "@/src/utils/interpolateTelemetries";
import { normalizeTimestamps } from "@/src/utils/normalizeTimestamps";
import { Camera } from "@rnmapbox/maps";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useRef } from "react";
import { Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useReplay } from "./hooks/useReplay";
import PreviewMap from "./PreviewMap";
import { radius } from "@/src/design-system/tokens/radius";
import { screenGutter } from "@/src/design-system/tokens/layout";

const PreviewScreen = ({ courseId }: { courseId: number }) => {
    const cameraRef = useRef<Camera | null>(null);

    const { data: course } = useQuery({
        queryKey: ["course", courseId],
        queryFn: () => getCourse(Number(courseId)),
        enabled: !!courseId,
    });

    const interpolatedTelemetries = useMemo(() => {
        return interpolateTelemetries(
            normalizeTimestamps(course?.telemetries ?? []),
            1000,
            1
        );
    }, [course]);

    const samples = useMemo(() => {
        return (
            interpolatedTelemetries?.map((telemetry) => ({
                x: telemetry.lng,
                y: telemetry.lat,
                d: telemetry.dist,
                e: telemetry.alt,
                p: telemetry.pace,
                c: telemetry.cadence,
                t: telemetry.timeStamp,
            })) ?? []
        );
    }, [interpolatedTelemetries]);

    const {
        state,
        progress,
        position,
        play,
        pause,
        reset,
        stats,
        seekToProgress,
        isReady,
    } = useReplay(course?.distance ?? 0, samples, {});

    return (
        <SafeAreaView style={{ flex: 1, gap: 20 }}>
            <Header titleText={course?.name ?? "Course Preview"} />
            <Pressable
                style={{
                    flex: 1,
                    marginHorizontal: screenGutter,
                    borderRadius: radius.base,
                    overflow: "hidden",
                }}
                onPress={() => {
                    if (state === "playing") {
                        pause();
                    } else if (state === "finished") {
                        reset();
                    } else {
                        play();
                    }
                }}
            >
                <PreviewMap
                    cameraRef={cameraRef}
                    route={samples}
                    lng={position.x}
                    lat={position.y}
                    heading={position.heading}
                    progress={progress}
                    pause={pause}
                    play={play}
                    seekToProgress={seekToProgress}
                    isReady={isReady}
                />
            </Pressable>
            <Section
                containerStyle={{ marginHorizontal: screenGutter, marginBottom: 6 }}
            >
                <StatRow
                    color="gray20"
                    style={{
                        justifyContent: "space-between",
                    }}
                    stats={[
                        {
                            value: ((course?.distance ?? 0) / 1000).toFixed(2),
                            unit: "km",
                            description: "전체 거리",
                        },
                        {
                            value: stats.elevation.toFixed(0),
                            unit: "m",
                            description: "고도",
                        },
                        {
                            value: course?.elevationGain
                                ? "+" + (course?.elevationGain ?? 1).toString()
                                : "0",
                            unit: "m",
                            description: "상승",
                        },
                        {
                            value: course?.elevationLoss?.toString() ?? "0",
                            unit: "m",
                            description: "하강",
                        },
                    ]}
                />
            </Section>
            <BottomAgreementButton
                isActive
                // 러닝을 시작하는 버튼이라 면이 흐른다
                theme="run"
                title="이 코스로 러닝"
                onPress={() => {
                    router.push(`/run/${courseId}/-1`);
                }}
            />
        </SafeAreaView>
    );
};

export default PreviewScreen;
