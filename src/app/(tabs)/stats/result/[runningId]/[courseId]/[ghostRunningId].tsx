import { ChevronIcon, ShareIcon } from "@/assets/svgs/svgs";
import {
    getCourse,
    getRun,
    getRunComperison,
    patchRunName,
    RunComperisonResponse,
} from "@/src/apis";
import { CourseDetailResponse } from "@/src/apis/types/course";
import StyledChart, { ChartEmpty } from "@/src/components/chart/StyledChart";
import { hasAltitude } from "@/src/components/chart/hasAltitude";
import ResultCourseMap, { mapCardStyle } from "@/src/components/result/ResultCourseMap";
import RunShot from "@/src/components/share/RunShot";
import { ShareBottomSheet } from "@/src/components/share/ShareBottomSheet";
import { ShareVariant } from "@/src/components/share/types";
import { Header, LoadingLayer, ScrollButton, Section, StatGrid, StatRow, useTabBarHeight, TabBar, Typography, showToast, useScrollTopButton } from "@/src/components/ui";
import BottomAgreementButton, { BOTTOM_ACTION_HEIGHT } from "@/src/components/sign/BottomAgreementButton";
import { RunChartSheet } from "@/src/features/result/components/RunChartSheet";
import { SplitSection } from "@/src/features/result/components/SplitSection";
import { Button } from "@/src/design-system/atoms/Button";
import { InlineInput } from "@/src/design-system/atoms/InlineInput";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import ReplayRecoder from "@/src/features/replay/ReplayRecoder";
import CourseRegisterModal from "@/src/features/result/components/CourseRegisterModal";
import GhostComparisonSection from "@/src/features/result/components/GhostComparisonSection";
import { useResultShare } from "@/src/features/result/hooks/useResultShare";
import { useResultStats } from "@/src/features/result/hooks/useResultStats";
import { getDate } from "@/src/utils/runUtils";
import { trackAmplitude } from "@/src/utils/trackAmplitude";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    Pressable,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View,
} from "react-native";
import { useSharedValue } from "react-native-reanimated";
import {
    SafeAreaView,
    useSafeAreaInsets,
} from "react-native-safe-area-context";

export type { ShareVariantWithVideo } from "@/src/features/result/hooks/useResultShare";


export default function Result() {
    const { runningId, courseId, ghostRunningId } = useLocalSearchParams();
    const { bottom } = useSafeAreaInsets();
    const tabBarHeight = useTabBarHeight();
    const router = useRouter();

    const [isTabBar, setIsTabBar] = useState(false);
    const [recordTitle, setRecordTitle] = useState("");

    const bottomSheetRef = useRef<BottomSheetModal>(null);
    const scrollViewRef = useRef<ScrollView>(null);
    const scrollTop = useScrollTopButton();
    const resultTrackRef = useRef({
        view: false,
        graphOpen: false,
        viewScroll: false,
        infoChange: false,
        graphDrag: false,
    });

    const runningMode = useMemo(() => {
        if (courseId === "-1") return "SOLO";
        if (ghostRunningId === "-1") return "COURSE";
        return "GHOST";
    }, [courseId, ghostRunningId]);

    // Data fetching
    const {
        data: runData,
        isLoading,
        isError,
    } = useQuery({
        queryKey: ["result", runningId],
        queryFn: () => getRun(Number(runningId)),
        enabled: !!runningId,
    });

    const { data: course } = useQuery<CourseDetailResponse>({
        queryKey: ["course", courseId],
        queryFn: () => getCourse(Number(courseId)),
        enabled: courseId !== "-1",
    });

    const { data: comparison } = useQuery<RunComperisonResponse>({
        queryKey: ["match-result", runningId],
        queryFn: () =>
            getRunComperison(Number(runningId), Number(ghostRunningId)),
        enabled: runningMode === "GHOST" && !!runningId && !!ghostRunningId,
    });

    // Custom hooks
    const {
        recordStats,
        intensityStats,
        terrainStats,
        runningStats,
        captureStats,
    } = useResultStats(runData ?? undefined);

    /** 그래프를 모아 보여 주는 시트 */
    const chartSheetRef = useRef<BottomSheetModal>(null);

    const {
        runShotVariant,
        replayProgress,
        runShotRef,
        shareBottomSheetRef,
        replayRecoderRef,
        showShareBottomSheet,
        handleShareBottomSheetSelect,
        handleShare,
        setReplayProgress,
    } = useResultShare({
        runningName: runData?.runningName,
        startedAt: runData?.startedAt,
        bottom,
        showToast,
    });

    // Chart state
    const isChartActive = useSharedValue(false);
    const chartPointIndex = useSharedValue(0);


    const DisplaySlideToAction = useMemo(() => {
        if (courseId === "-1" && ghostRunningId === "-1") {
            const canMakeCourse = !runData?.courseInfo?.isPublic;
            if (canMakeCourse) {
                return (
                    <BottomAgreementButton
                        isActive
                        title="코스 등록"
                        onPress={() => bottomSheetRef.current?.present()}
                        topStroke
                    />
                );
            }
        }
        setIsTabBar(true);
        return <TabBar />;
    }, [courseId, ghostRunningId, runData?.courseInfo?.isPublic]);

    useEffect(() => {
        if (!resultTrackRef.current.view) {
            resultTrackRef.current.view = true;
            trackAmplitude("run_detail_view");
        }
    }, []);

    useEffect(() => {
        if (runData?.runningName) {
            setRecordTitle(runData.runningName);
        }
    }, [runData?.runningName]);

    if (isLoading) return <></>;
    if (isError) {
        router.replace("/");
        return null;
    }

    return (
        runData && (
            <>
                <SafeAreaView style={styles.container}>
                    <Header titleText={getDate(runData.startedAt)} />
                    <ScrollView
                        ref={scrollViewRef}
                        onScroll={scrollTop.onScroll}
                        scrollEventThrottle={scrollTop.scrollEventThrottle}
                        // 탭 바가 설 때는 내용이 그 밑으로 흘러가되
                        // 끝까지 읽을 수 있도록 그만큼 아래를 더 갖는다
                        contentContainerStyle={[
                            styles.content,
                            isTabBar && { paddingBottom: tabBarHeight },
                        ]}
                        keyboardShouldPersistTaps="handled"
                        onScrollEndDrag={() => {
                            if (!resultTrackRef.current.viewScroll) {
                                resultTrackRef.current.viewScroll = true;
                                trackAmplitude("run_detail_view_movement", {
                                    action: "scroll",
                                });
                            }
                        }}
                    >
                        {/* 제목 파트 */}
                        <View style={styles.titleContainer}>
                            <View style={styles.titleInputContainer}>
                                <InlineInput
                                    defaultValue={runData.runningName}
                                    placeholder="제목을 입력해 주세요"
                                    onChangeText={setRecordTitle}
                                    onBlur={async () => {
                                        await patchRunName(
                                            Number(runningId),
                                            recordTitle
                                        );
                                        showToast(
                                            "success",
                                            "러닝명이 변경되었습니다",
                                            bottom
                                        );
                                    }}
                                />
                            </View>
                            <Pressable onPress={showShareBottomSheet}>
                                <ShareIcon color={darkTheme.ui07} />
                            </Pressable>
                        </View>

                        {/* 기록 — 얼마나 달렸나.
                            달리고 나서 입으로 말하는 세 가지다.
                            거리는 이 기록이 무엇이었는지를 한 값으로 말하므로
                            격자에 섞지 않고 혼자 큰 숫자로 세운다. */}
                        <Section>
                            <View style={styles.heroDistance}>
                                <Typography variant="hero" color="white">
                                    {runData.recordInfo.distance.toFixed(2)}
                                </Typography>
                                <Typography variant="subhead1" color="gray40">
                                    킬로미터
                                </Typography>
                            </View>
                            {/* 거리와 한 묶음이라 다른 섹션보다 한 단계 크다 */}
                            <StatGrid
                                stats={recordStats}
                                columns={2}
                                variant="display1"
                            />
                        </Section>

                        {/* 운동 강도 — 얼마나 힘들었나 */}
                        <Section
                            title="운동 강도"
                            titleColor="white"
                            titleVariant="sectionhead"
                        >
                            <StatGrid stats={intensityStats} />
                        </Section>

                        {/* 고도 — 어떤 길이었나.
                            바로 아래 지도가 이어지므로 길 이야기가 붙어 간다. */}
                        <Section
                            title="고도"
                            titleColor="white"
                            titleVariant="sectionhead"
                        >
                            <StatGrid stats={terrainStats} columns={2} />
                        </Section>

                        {/* 구간 기록 — 평균 하나로는 어떻게 달렸는지 알 수 없다 */}
                        <SplitSection telemetries={runData.telemetries} />

                        {/* 코스 지도 파트 */}
                        <View style={styles.mapContainer}>
                            <ResultCourseMap
                                telemetries={runData.telemetries ?? []}
                                isChartActive={isChartActive}
                                chartPointIndex={chartPointIndex}
                                yKey="pace"
                            />
                            {courseId !== "-1" && course?.name && (
                                <TouchableOpacity
                                    onPress={() =>
                                        router.push(
                                            `/profile/${courseId}/detail`
                                        )
                                    }
                                    style={styles.courseLink}
                                >
                                    <Typography variant="body2" color="gray40">
                                        {course?.name} 코스
                                    </Typography>
                                    <ChevronIcon color={darkTheme.ui07} />
                                </TouchableOpacity>
                            )}
                        </View>

                        {/* 그래프는 자세히 들여다보는 것이라 따로 연다 */}
                        <Button
                            title="기록 자세히 보기"
                            onPress={() => chartSheetRef.current?.present()}
                            size="medium"
                            theme="ui01"
                            block
                        />

                        {runningMode !== "GHOST" && (
                            <Section
                                title="내 러닝 정보"
                                titleColor="white"
                                titleVariant="sectionhead"
                            >
                                <StatRow
                                    color="gray20"
                                    style={{ gap: spacing[20] }}
                                    stats={runningStats}
                                />
                            </Section>
                        )}

                        {runningMode === "GHOST" && comparison && (
                            <GhostComparisonSection comparison={comparison} />
                        )}
                    </ScrollView>

                    {DisplaySlideToAction}
                </SafeAreaView>

                <ScrollButton
                    visible={scrollTop.visible}
                    onPress={() =>
                        scrollViewRef.current?.scrollTo({ y: 0, animated: true })
                    }
                    bottomInset={
                        isTabBar ? tabBarHeight : BOTTOM_ACTION_HEIGHT
                    }
                />

                <RunChartSheet
                    sheetRef={chartSheetRef}
                    telemetries={runData.telemetries}
                    isChartActive={isChartActive}
                    chartPointIndex={chartPointIndex}
                    bottomInset={
                        isTabBar ? tabBarHeight : BOTTOM_ACTION_HEIGHT
                    }
                    onPointTrack={() => {
                        if (!resultTrackRef.current.graphOpen) {
                            resultTrackRef.current.graphOpen = true;
                            trackAmplitude("run_detail_view_movement", {
                                action: "graph_point_click",
                            });
                        }
                    }}
                />

                <CourseRegisterModal
                    bottomSheetRef={bottomSheetRef}
                    courseInfoId={runData.courseInfo.id}
                    distance={runData.recordInfo.distance}
                    elevationGain={runData.recordInfo.elevationGain}
                    courseId={courseId as string}
                    bottom={bottom}
                />

                {replayProgress >= 0 && runShotVariant === "video" && (
                    <LoadingLayer progress={replayProgress}>
                        <Pressable
                            onPress={() => replayRecoderRef.current?.reset()}
                        >
                            <Typography variant="body3" color="gray40">
                                취소하기
                            </Typography>
                        </Pressable>
                    </LoadingLayer>
                )}

                <ShareBottomSheet
                    bottomSheetRef={shareBottomSheetRef}
                    selected={runShotVariant}
                    onSelect={handleShareBottomSheetSelect}
                    onShare={handleShare}
                />

                {runShotVariant !== "video" && (
                    <RunShot
                        ref={runShotRef}
                        title={runData.runningName}
                        fileName={runData.runningName + ".png"}
                        telemetries={runData.telemetries ?? []}
                        distance={runData.recordInfo.distance.toFixed(2)}
                        type="share"
                        stats={captureStats}
                        variant={runShotVariant as ShareVariant}
                    />
                )}

                {runShotVariant === "video" && (
                    <ReplayRecoder
                        ref={replayRecoderRef}
                        telemetries={runData.telemetries ?? []}
                        visualFps={60}
                        width={360}
                        height={350}
                        autoShare={true}
                        name={runData.runningName}
                        distance={runData.recordInfo.distance.toFixed(2)}
                        stats={captureStats}
                        onProgress={setReplayProgress}
                        onFinish={() => setReplayProgress(-1)}
                    />
                )}
            </>
        )
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: darkTheme.uiBackground,
    },
    // 단위는 숫자 아래에 붙인다. 옆에 두면 60 짜리 숫자의 밑선에 맞추느라
    // 단위가 떠 보이고, 숫자가 길어지면 줄바꿈 자리를 두고 다툰다.
    heroDistance: {
        gap: spacing[4],
    },
    content: {
        backgroundColor: darkTheme.uiBackground,
        marginHorizontal: spacing[16],
        marginTop: spacing[20],
        gap: spacing[20],
        paddingBottom: spacing[20],
    },
    titleContainer: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    titleInputContainer: {
        flexDirection: "row",
        gap: spacing[4],
        alignItems: "center",
        justifyContent: "flex-start",
        flex: 1,
        maxWidth: "50%",
    },
    mapContainer: {
        ...mapCardStyle,
        width: "100%",
    },
    courseLink: {
        flexDirection: "row",
        alignItems: "center",
        marginVertical: spacing[12],
    },
});
