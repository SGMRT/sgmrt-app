import { ChevronIcon } from "@/assets/svgs/svgs";
import { getCourse, getRunsByCourse } from "@/src/apis";
import { CourseDetailResponse } from "@/src/apis/types/course";
import StyledChart, { ChartEmptyMessage } from "@/src/components/chart/StyledChart";
import { hasAltitude } from "@/src/components/chart/hasAltitude";
import { UserGhostRow } from "@/src/components/map/courseInfo/GhostRow/UserGhostRow";
import { GhostGuide } from "@/src/components/onboarding/GhostGuide";
import ResultCorseMap, { mapCardStyle } from "@/src/components/result/ResultCourseMap";
import RunShot, { RunShotHandle } from "@/src/components/share/RunShot";
import { Header, ICON_HIT_SLOP, ScrollButton, Section, ShareButton, HintIcon, StatRow, useTabBarHeight, TabBar, Typography, UserCount, useScrollTopButton } from "@/src/components/ui";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { devLog } from "@/src/utils/devLog";
import { getDate, getFormattedPace, getRunTime } from "@/src/utils/runUtils";
import { useQuery } from "@tanstack/react-query";
import * as FileSystem from "expo-file-system/legacy";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, TouchableOpacity, View, type ScrollViewInstance } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Divider } from "@/src/design-system/atoms/Divider";

export default function Result() {
    const { courseId } = useLocalSearchParams();

    const scrollViewRef = useRef<ScrollViewInstance>(null);
    const scrollTop = useScrollTopButton();
    const router = useRouter();
    const tabBarHeight = useTabBarHeight();

    const [showInfo, setShowInfo] = useState(false);

    const onBack = () => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace("/(tabs)/home");
        }
    };

    const isChartActive = useSharedValue(false);
    const chartPointIndex = useSharedValue(0);

    const { data: course } = useQuery<CourseDetailResponse>({
        queryKey: ["course", courseId],
        queryFn: () => getCourse(Number(courseId)),
        enabled: courseId !== "-1",
    });

    const courseAverageStats = useMemo(() => {
        return [
            {
                description: "전체 거리",
                value: ((course?.distance ?? 0) / 1000).toFixed(2),
                unit: "km",
            },
            {
                description: "상승 고도",
                value: Math.round(course?.elevationGain ?? 0).toString(),
                unit: "m",
            },
            {
                description: "하강 고도",
                value: Math.abs(
                    Math.round(course?.elevationLoss ?? 0)
                ).toString(),
                unit: "m",
            },
        ];
    }, [course]);

    const runShotRef = useRef<RunShotHandle>(null);

    const captureMap = useCallback(async () => {
        try {
            const uri = await runShotRef.current?.capture?.();

            if (!uri) return null;

            const safeName = (course?.name ?? "run").replace(/\s+/g, "_");
            const filename = `${safeName}.png`;
            const targetPath = `${FileSystem.cacheDirectory}/${filename}`;

            await FileSystem.copyAsync({
                from: uri,
                to: targetPath,
            });

            return targetPath;
        } catch (error) {
            devLog("captureMap error: ", error);
            return null;
        }
    }, [course?.name]);

    const courseIdNumber = useMemo(() => {
        return Number(courseId);
    }, [courseId]);

    const isCourseIdValid = useMemo(() => {
        return courseId !== "-1" && courseId !== undefined && courseId !== null;
    }, [courseId]);

    const { data: haveRuns = false } = useQuery({
        queryKey: ["runsByCourse", courseIdNumber],
        queryFn: async () => {
            const runs = await getRunsByCourse(courseIdNumber);
            return runs.length > 0;
        },
        enabled: isCourseIdValid,
    });

    return (
        course && (
            <>
                <SafeAreaView
                    style={styles.container}
                >
                    <Header
                        titleText={getDate(course?.createdAt ?? 0)}
                        onBack={onBack}
                    />
                    <ScrollView
                        ref={scrollViewRef}
                        onScroll={scrollTop.onScroll}
                        scrollEventThrottle={scrollTop.scrollEventThrottle}
                        /* 내용은 알약 밑으로 흘러가고, 끝까지 읽을 수 있도록
                           스크롤하는 쪽이 제 아래 여백으로 그만큼을 더 갖는다.
                           바깥 여백으로 비우면 알약 뒤에 화면 바닥색이 띠로
                           깔린다. 까닭은 `useTabBarHeight` 에 적어 두었다. */
                        contentContainerStyle={[
                            styles.content,
                            // 원래 갖던 아래 여백에 탭 바 몫을 더한다
                            { paddingBottom: tabBarHeight + spacing[20] },
                        ]}
                        keyboardShouldPersistTaps="handled"
                    >
                        {/* 제목 파트 */}
                        <View style={styles.titleContainer}>
                            <View style={styles.titleInputContainer}>
                                <Typography
                                    variant="headline"
                                    color="white"
                                    numberOfLines={1}
                                >
                                    {course?.name}
                                </Typography>
                                <Divider />
                                <UserCount
                                    userCount={course?.totalRunsCount ?? 0}
                                    variant="body2"
                                />
                            </View>
                            <ShareButton
                                title={course?.name}
                                message={getDate(course?.createdAt ?? 0).trim()}
                                filename={course?.name + ".png"}
                                getUri={captureMap}
                            />
                        </View>

                        {/* 코스 지도 파트 */}
                        <View style={mapCardStyle}>
                            <ResultCorseMap
                                telemetries={course?.telemetries ?? []}
                                isChartActive={isChartActive}
                                chartPointIndex={chartPointIndex}
                                yKey="alt"
                            />
                            {haveRuns && (
                                <TouchableOpacity
                                    onPress={() => {
                                        router.push({
                                            pathname: "/stats",
                                            params: {
                                                courseId: courseId ?? undefined,
                                                courseName:
                                                    course?.name ?? undefined,
                                            },
                                        });
                                    }}
                                    style={{
                                        flexDirection: "row",
                                        alignItems: "center",
                                        marginVertical: spacing[12],
                                    }}
                                >
                                    <Typography variant="body2" color="gray40">
                                        내 기록 보기
                                    </Typography>
                                    <ChevronIcon color={darkTheme.ui07} />
                                </TouchableOpacity>
                            )}
                        </View>

                        {/* 내 페이스 및 코스 정보 파트 */}
                        <Section
                            title="코스 정보"
                            titleColor="white"
                            titleVariant="sectionhead"
                        >
                            <StatRow
                                color="gray20"
                                style={{
                                    gap: spacing[20],
                                }}
                                stats={courseAverageStats}
                            />
                            {hasAltitude(course?.telemetries) ? (
                                <StyledChart
                                    label={"고도"}
                                    data={course?.telemetries ?? []}
                                    xKey="dist"
                                    yKeys={["alt"]}
                                    showToolTip={true}
                                    onPointChange={(payload) => {
                                        isChartActive.value = payload.isActive;
                                        chartPointIndex.value = payload.index;
                                    }}
                                    expandable
                                />
                            ) : (
                                <ChartEmptyMessage
                                    label="고도"
                                    message="고도가 기록되지 않았어요"
                                />
                            )}
                        </Section>

                        {/* 고스트 */}
                        {course?.myGhostInfo && (
                            <Section
                                title="내 고스트"
                                titleColor="white"
                                titleVariant="sectionhead"
                                titleRightChildren={
                                    /* 기호만 둔다. 섹션 제목이 이미 "내 고스트"라
                                       옆의 "고스트"는 같은 말을 한 번 더 했다. */
                                    <TouchableOpacity
                                        onPress={() => {
                                            setShowInfo(true);
                                        }}
                                        hitSlop={ICON_HIT_SLOP}
                                    >
                                        <HintIcon />
                                    </TouchableOpacity>
                                }
                            >
                                <UserGhostRow
                                    profileUrl={
                                        course?.myGhostInfo?.runnerProfileUrl ??
                                        ""
                                    }
                                    stats={[
                                        {
                                            description: "시간",
                                            value: getRunTime(
                                                course?.myGhostInfo?.duration ??
                                                    0
                                            ),
                                        },
                                        {
                                            description: "페이스",
                                            value: getFormattedPace(
                                                course?.myGhostInfo
                                                    ?.averagePace ?? 0
                                            ),
                                        },
                                        {
                                            description: "케이던스",
                                            value:
                                                course?.myGhostInfo?.cadence ??
                                                0,
                                            unit: "spm",
                                        },
                                    ]}
                                />
                            </Section>
                        )}
                    </ScrollView>
                    <ScrollButton
                        visible={scrollTop.visible}
                        onPress={() => {
                            scrollViewRef.current?.scrollTo({
                                y: 0,
                                animated: true,
                            });
                        }}
                        bottomInset={5}
                    />
                </SafeAreaView>
                <RunShot
                    ref={runShotRef}
                    fileName={course?.name + ".png"}
                    telemetries={course?.telemetries ?? []}
                    type="share"
                    title={course?.name}
                    distance={((course?.distance ?? 0) / 1000).toFixed(2)}
                    stats={courseAverageStats}
                />
                <GhostGuide
                    show={showInfo}
                    handleClose={() => setShowInfo(false)}
                />
            </>
        )
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: darkTheme.uiBackground,
    },
    titleInputContainer: {
        flexDirection: "row",
        gap: spacing[6],
        alignItems: "center",
        justifyContent: "flex-start",
        flex: 1,
        maxWidth: "50%",
    },
    content: {
        backgroundColor: darkTheme.uiBackground,
        marginHorizontal: spacing[16],
        marginTop: spacing[20],
        paddingBottom: spacing[20],
        gap: spacing[20],
    },
    titleContainer: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    timeText: {
        fontFamily: "SpoqaHanSansNeo-Bold",
        fontSize: 60,
        color: "white",
        lineHeight: 81.3,
        textAlign: "center",
    },
    bottomSheetContent: {
        paddingVertical: spacing[32],
        alignItems: "center",
        justifyContent: "center",
        gap: spacing[4],
    },
    handle: {
        paddingTop: spacing[12],
        paddingBottom: 0,
    },
    shareButton: {
        marginLeft: spacing[8],
        flex: 1,
    },
});
