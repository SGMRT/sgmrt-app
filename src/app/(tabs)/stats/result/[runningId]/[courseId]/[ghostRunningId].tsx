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
import { Header, LoadingLayer, ScrollButton, Section, StatRow, TAB_BAR_HEIGHT, TabBar, Typography, showToast, useScrollTopButton } from "@/src/components/ui";
import {
    SegmentOption,
    SegmentedControl,
} from "@/src/design-system/molecules/SegmentedControl";
import BottomAgreementButton, { BOTTOM_ACTION_HEIGHT } from "@/src/components/sign/BottomAgreementButton";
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

type DisplayMode = "pace" | "course";

/** 결과 화면에서 보여 줄 두 갈래. */
const DISPLAY_MODE_TABS: SegmentOption<DisplayMode>[] = [
    { key: "pace", title: "내 페이스" },
    { key: "course", title: "코스 정보" },
];

export default function Result() {
    const { runningId, courseId, ghostRunningId } = useLocalSearchParams();
    const { bottom } = useSafeAreaInsets();
    const router = useRouter();

    const [displayMode, setDisplayMode] = useState<DisplayMode>("pace");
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
    const { paceStats, courseStats, runningStats, captureStats } =
        useResultStats(runData ?? undefined);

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

    /**
     * 보여 줄 갈래를 고른다.
     *
     * 예전에는 버튼 하나로 번갈아 바꿨다. 그러면 제목은 지금 보는 것을 쓰고
     * 버튼은 아직 안 보는 것을 써서, 둘을 다 읽어야 어디에 있는지 알 수 있었다.
     * 또 고르기 전에는 다른 갈래가 있다는 것조차 보이지 않았다.
     * 탭은 둘을 같이 세워 두고 고른 쪽만 밑줄로 가리킨다.
     */
    const selectDisplayMode = (mode: DisplayMode) => {
        if (mode === displayMode) return;
        if (!resultTrackRef.current.infoChange) {
            resultTrackRef.current.infoChange = true;
            trackAmplitude("run_detail_view_movement", {
                action: "change_button_click",
            });
        }
        setDisplayMode(mode);
    };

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
                        contentContainerStyle={styles.content}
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

                        {/* 코스 지도 파트 */}
                        <View style={styles.mapContainer}>
                            <ResultCourseMap
                                telemetries={runData.telemetries ?? []}
                                isChartActive={isChartActive}
                                chartPointIndex={chartPointIndex}
                                yKey={displayMode === "pace" ? "pace" : "alt"}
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

                        {/* 내 페이스 및 코스 정보 파트 */}
                        {/* 제목 자리를 택일이 대신한다.
                            이 카드는 한 가지를 보여 주는 곳이 아니라 두 갈래 중
                            하나를 고르는 곳이라, 머리에 와야 할 것은 지금 보는
                            것의 이름이 아니라 고를 수 있는 것들이다.

                            밑줄 탭이 아니라 세그먼트다. 밑줄은 화면이 갈린다는
                            뜻이라 카드 안에 두면 카드 안에 또 하나의 화면 머리가
                            생긴다. 제 테두리를 가진 한 덩어리여야 "이 카드 안에서만
                            바뀐다" 는 범위가 읽힌다. */}
                        <Section>
                            <SegmentedControl
                                options={DISPLAY_MODE_TABS}
                                selected={displayMode}
                                onSelect={selectDisplayMode}
                            />
                            <StatRow
                                color="gray20"
                                style={{ gap: spacing[20] }}
                                stats={
                                    displayMode === "pace"
                                        ? paceStats
                                        : courseStats
                                }
                            />
                            {displayMode === "course" &&
                            !hasAltitude(runData.telemetries) ? (
                                <ChartEmpty
                                    label="고도"
                                    message="고도가 기록되지 않았어요"
                                />
                            ) : (
                                <StyledChart
                                    label={
                                        displayMode === "pace"
                                            ? "페이스"
                                            : "고도"
                                    }
                                    data={runData.telemetries}
                                    xKey="dist"
                                    yKeys={
                                        displayMode === "pace" ? ["pace"] : ["alt"]
                                    }
                                    invertYAxis={displayMode === "pace"}
                                    showToolTip={true}
                                    onPointChange={(payload) => {
                                        if (!resultTrackRef.current.graphOpen) {
                                            resultTrackRef.current.graphOpen = true;
                                            trackAmplitude(
                                                "run_detail_view_movement",
                                                { action: "graph_point_click" }
                                            );
                                        }
                                        isChartActive.value = payload.isActive;
                                        chartPointIndex.value = payload.index;
                                    }}
                                    onExpand={() => {
                                        if (!resultTrackRef.current.graphOpen) {
                                            resultTrackRef.current.graphOpen = true;
                                            trackAmplitude(
                                                "run_detail_view_movement",
                                                { action: "graph_open" }
                                            );
                                        }
                                    }}
                                    expandable
                                />
                            )}
                        </Section>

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

                    {isTabBar && <View style={{ height: TAB_BAR_HEIGHT }} />}
                    {DisplaySlideToAction}
                </SafeAreaView>

                <ScrollButton
                    visible={scrollTop.visible}
                    onPress={() =>
                        scrollViewRef.current?.scrollTo({ y: 0, animated: true })
                    }
                    bottomInset={
                        isTabBar ? TAB_BAR_HEIGHT : BOTTOM_ACTION_HEIGHT
                    }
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
