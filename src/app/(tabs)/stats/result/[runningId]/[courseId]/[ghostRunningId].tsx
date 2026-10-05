import { ChevronIcon, ShareIcon } from "@/assets/svgs/svgs";
import {
    getCourse,
    getRun,
    getRunComperison,
    patchRunName,
    RunComperisonResponse,
} from "@/src/apis";
import { CourseDetailResponse } from "@/src/apis/types/course";
import StyledChart, { ChartEmptyMessage } from "@/src/components/chart/StyledChart";
import { hasAltitude } from "@/src/components/chart/hasAltitude";
import { hasBpm } from "@/src/components/chart/hasBpm";
import ResultCourseMap, { mapCardStyle } from "@/src/components/result/ResultCourseMap";
import RunShot from "@/src/components/share/RunShot";
import { ShareBottomSheet } from "@/src/components/share/ShareBottomSheet";
import { ShareVariant } from "@/src/components/share/types";
import { Header, LoadingLayer, ScrollButton, Section, StatGrid, useTabBarHeight, TabBar, Typography, showToast, useScrollTopButton } from "@/src/components/ui";
import BottomAgreementButton, { BOTTOM_ACTION_HEIGHT } from "@/src/components/sign/BottomAgreementButton";
import { SplitSection } from "@/src/features/result/components/SplitSection";
import { ChartCard } from "@/src/features/result/components/ChartCard";
import { InlineInput } from "@/src/design-system/atoms/InlineInput";
import { darkTheme } from "@/src/design-system/themes/dark";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { TimeOfDaySurface } from "@/src/design-system/atoms/TimeOfDaySurface";
import { GlassEdge } from "@/src/design-system/atoms/GlassEdge";
import ReplayRecoder from "@/src/features/replay/ReplayRecoder";
import CourseRegisterModal from "@/src/features/result/components/CourseRegisterModal";
import GhostComparisonSection from "@/src/features/result/components/GhostComparisonSection";
import { useResultShare } from "@/src/features/result/hooks/useResultShare";
import { useResultStats } from "@/src/features/result/hooks/useResultStats";
import { getDate, getFormattedPace, getTimeOfDay } from "@/src/utils/runUtils/index";
import { trackAmplitude } from "@/src/utils/trackAmplitude";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
        captureStats,
    } = useResultStats(runData ?? undefined);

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
     * 그래프에서 짚은 점을 지도에 건넨다.
     *
     * 그래프가 셋(페이스·고도·심박)이고 가리키는 자리는 하나다. 손잡이를
     * 그래프마다 두면 어느 그래프를 짚었느냐에 따라 지도가 다른 것을 가리키게
     * 되고, 실제로는 마지막에 짚은 것만 남아야 한다. 한 곳에서 받는다.
     */
    const onChartPoint = useCallback(
        (payload: { isActive: boolean; index: number }) => {
            if (!resultTrackRef.current.graphOpen) {
                resultTrackRef.current.graphOpen = true;
                trackAmplitude("run_detail_view_movement", {
                    action: "graph_point_click",
                });
            }
            isChartActive.value = payload.isActive;
            chartPointIndex.value = payload.index;
        },
        [isChartActive, chartPointIndex]
    );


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
                        contentContainerStyle={styles.content}
                        // 내용은 탭 바 위에서 끝난다. 안쪽 여백으로 두면
                        // 내용이 유리 뒤로 흘러가 탭 바 뒤에 카드 면이 비친다.
                        style={isTabBar ? { marginBottom: tabBarHeight } : undefined}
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
                            격자에 섞지 않고 혼자 큰 숫자로 세운다.

                            이 카드에만 시간대의 빛을 깐다. 러닝 이름이
                            "수요일 아침 러닝" 이라 적힐 뿐 화면은 언제 달렸든
                            같은 회색이었다. 빛이 글자를 읽기 전에 그날이
                            어느 때였는지 말한다.

                            자르는 일은 바깥 뷰가 맡는다. 빛이 카드를 꽉 채우고
                            모서리까지 가므로, 자르지 않으면 둥근 구석 바깥으로
                            네모난 빛이 삐져나온다. */}
                        <View style={styles.heroCard}>
                            {/* 빛은 내용 **뒤**에 깔린다. 위에 얹었더니 반대쪽
                                구석의 그늘이 흰 숫자까지 덮어, 60pt 짜리
                                "0.54" 가 흰색이 아니라 회색으로 읽혔다.
                                카드의 바탕색은 이 바깥 틀이 들고, 가운데
                                `Section` 은 면 없이 내용만 얹는다. */}
                            <TimeOfDaySurface
                                timeOfDay={getTimeOfDay(runData.startedAt)}
                            />
                            {/* 가장자리의 빛은 시간대의 빛 **위에** 얹힌다.
                                선만 그리는 겹이라 아래에 깔린 빛을 지우지
                                않는다. 안쪽을 다시 칠해 선을 남기던 때는
                                그 칠이 시간대의 빛을 통째로 덮었다. */}
                            <GlassEdge radius={radius.base} />
                            <Section containerStyle={styles.heroCardSurface}>
                                <View style={styles.heroDistance}>
                                    <Typography variant="hero" color="white">
                                        {runData.recordInfo.distance.toFixed(2)}
                                    </Typography>
                                    <Typography
                                        variant="subhead1"
                                        color="gray40"
                                    >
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
                        </View>

                        {/* 운동 강도 — 얼마나 힘들었나 */}
                        <Section
                            title="운동 강도"
                            titleColor="white"
                            titleVariant="sectionhead"
                            glassEdge
                        >
                            <StatGrid stats={intensityStats} />
                        </Section>

                        {/* 고도 — 어떤 길이었나.
                            바로 아래 지도가 이어지므로 길 이야기가 붙어 간다. */}
                        <Section
                            title="고도"
                            titleColor="white"
                            titleVariant="sectionhead"
                            glassEdge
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

                        {/* 그래프는 지도 바로 아래에 편다.
                            한때 "기록 자세히 보기" 를 눌러야 열리는 시트에
                            들어 있었다. 그래프는 달리고 나서 가장 궁금한 것
                            중 하나인데, 한 번 더 눌러야 나오면 거기 있다는
                            것조차 모르는 사람이 생긴다. 게다가 지도와 그래프는
                            같은 길을 두 가지로 그린 것이라 떨어뜨려 놓으면
                            어느 지점이 어디인지 이어 보기 어렵다.

                            점을 짚으면 위 지도의 표시가 따라 움직인다.
                            셋이 같은 손잡이(`onChartPoint`)를 쓰므로
                            어느 그래프를 짚든 지도는 같은 자리를 가리킨다. */}
                        <ChartCard
                            title="페이스"
                            summary={getFormattedPace(
                                runData.recordInfo.averagePace
                            )}
                        >
                            <StyledChart
                                label="페이스"
                                showLabel={false}
                                data={runData.telemetries}
                                xKey="dist"
                                yKeys={["pace"]}
                                invertYAxis
                                showToolTip
                                onPointChange={onChartPoint}
                            />
                        </ChartCard>

                        <ChartCard
                            title="고도"
                            summary={
                                hasAltitude(runData.telemetries)
                                    ? `${Math.round(
                                          runData.recordInfo.elevationAverage
                                      )}m`
                                    : undefined
                            }
                        >
                            {hasAltitude(runData.telemetries) ? (
                                <StyledChart
                                    label="고도"
                                    showLabel={false}
                                    data={runData.telemetries}
                                    xKey="dist"
                                    yKeys={["alt"]}
                                    showToolTip
                                    onPointChange={onChartPoint}
                                />
                            ) : (
                                <ChartEmptyMessage message="고도가 기록되지 않았어요" />
                            )}
                        </ChartCard>

                        <ChartCard
                            title="심박수"
                            summary={
                                hasBpm(runData.telemetries)
                                    ? `${runData.recordInfo.bpm}bpm`
                                    : undefined
                            }
                        >
                            {hasBpm(runData.telemetries) ? (
                                <StyledChart
                                    label="심박수"
                                    showLabel={false}
                                    data={runData.telemetries}
                                    xKey="dist"
                                    yKeys={["bpm"]}
                                    showToolTip
                                    onPointChange={onChartPoint}
                                />
                            ) : (
                                <ChartEmptyMessage message="심박수가 기록되지 않았어요" />
                            )}
                        </ChartCard>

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
    /**
     * 시간대의 빛을 카드 모양대로 자르는 틀.
     *
     * 모서리는 `Section` 과 같은 값이라야 한다. 바깥이 더 각지면 빛의
     * 네 구석이 카드 밖으로 비어져 나오고, 더 둥글면 카드의 구석이 깎인다.
     */
    heroCard: {
        backgroundColor: darkTheme.ui01,
        borderRadius: radius.base,
        overflow: "hidden",
    },
    // 면과 모서리는 자르는 바깥 틀이 갖는다. 안쪽이 또 바탕색을 가지면
    // 그 색이 빛을 덮어 카드가 다시 평평한 회색이 된다.
    heroCardSurface: {
        backgroundColor: "transparent",
        borderRadius: 0,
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
