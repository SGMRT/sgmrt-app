import RunShot, { RunShotHandle } from "@/src/components/share/RunShot";
import {
    Header,
    LoadingLayer,
    showCompactToast,
    StatRow,
    Typography,
} from "@/src/components/ui";
import { Button } from "@/src/design-system/atoms/Button";
import { wait } from "@/src/features/workoutSync/utils";
import {
    buildWatchRun,
    findWatchWorkouts,
    WatchRun,
} from "@/src/features/workoutSync/watchWorkouts";
import { localWorkoutSyncStore } from "@/src/store/workoutSyncStore";
import colors from "@/src/theme/colors";
import { getFormattedPace, getRunTime, saveRunning } from "@/src/utils/runUtils";
import { captureError, ERROR_PRIORITY } from "@/src/utils/sentryTools";
import { useQueryClient } from "@tanstack/react-query";
import { SplashScreen, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const WAIT_BEFORE_CAPTURE_MS = 2000;

/** 워치에서만 뛴 러닝을 골라 폰 기록으로 옮긴다. 자동으로 옮기지 않은 지난 운동용이다. */
export default function StatsSync() {
    const router = useRouter();
    const queryClient = useQueryClient();
    const runShotRef = useRef<RunShotHandle>(null);
    const [workouts, setWorkouts] = useState<WatchRun[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedWorkout, setSelectedWorkout] = useState<WatchRun | null>(
        null
    );
    const [isSyncing, setIsSyncing] = useState(false);

    const addImportedId = localWorkoutSyncStore((s) => s.addImportedId);

    const syncSelected = useCallback(async () => {
        if (isSyncing || !selectedWorkout) return;
        setIsSyncing(true);
        try {
            // 지도 렌더링 여유 시간. 못 찍으면 썸네일 없이 저장한다.
            await wait(WAIT_BEFORE_CAPTURE_MS);
            const uri =
                (await runShotRef.current?.capture().catch(() => null)) ?? null;

            const response = await saveRunning({
                ...selectedWorkout,
                thumbnailUri: uri,
            });
            addImportedId(selectedWorkout.workoutId);
            queryClient.invalidateQueries({ queryKey: ["runs"] });
            router.replace({
                pathname: "/stats/result/[runningId]/[courseId]/[ghostRunningId]",
                params: {
                    runningId: response.runningId.toString(),
                    courseId: "-1",
                    ghostRunningId: "-1",
                },
            });
        } catch (error) {
            captureError(
                "watchSync.manual.save",
                error,
                undefined,
                { where: "watchSync" },
                ERROR_PRIORITY.LOW
            );
            showCompactToast("저장에 실패했습니다. 다시 시도해 주세요.");
        } finally {
            setIsSyncing(false);
        }
    }, [isSyncing, selectedWorkout, addImportedId, queryClient, router]);

    useEffect(() => {
        SplashScreen.hideAsync().catch(() => {});
        let cancelled = false;

        const loadWorkouts = async () => {
            try {
                const proxies = await findWatchWorkouts({
                    excludeIds: localWorkoutSyncStore.getState().importedWorkoutIds,
                });
                const runs = (await Promise.all(proxies.map(buildWatchRun))).filter(
                    (r): r is WatchRun => r != null
                );
                if (!cancelled) setWorkouts(runs);
            } catch (e) {
                captureError(
                    "watchSync.manual.load",
                    e,
                    undefined,
                    { where: "watchSync" },
                    ERROR_PRIORITY.LOW
                );
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        loadWorkouts();
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <>
            {isSyncing && <LoadingLayer />}
            <SafeAreaView
                style={{
                    flex: 1,
                    backgroundColor: "#111111",
                    paddingHorizontal: 16.5,
                }}
            >
                <Header titleText="고스트러너 워치 운동 데이터 동기화" />
                <ScrollView
                    contentContainerStyle={{
                        paddingTop: 16,
                        paddingBottom: 24,
                    }}
                >
                    {workouts.map((w) => {
                        const isSelected = selectedWorkout === w;
                        const km =
                            (w.userDashboardData.totalDistance ?? 0) / 1000;

                        return (
                            <TouchableOpacity
                                key={w.workoutId}
                                onPress={() =>
                                    setSelectedWorkout((prev) =>
                                        prev === w ? null : w
                                    )
                                }
                                style={{
                                    paddingVertical: isSelected ? 9 : 10,
                                    paddingHorizontal: isSelected ? 11 : 12,
                                    marginBottom: 8,
                                    borderRadius: 12,
                                    borderWidth: isSelected ? 2 : 1,
                                    borderColor: isSelected
                                        ? colors.primary
                                        : colors.gray[80],
                                    backgroundColor: isSelected
                                        ? "rgba(226, 255, 0, 0.12)"
                                        : "rgba(255,255,255,0.05)",
                                }}
                            >
                                <Typography
                                    variant="caption1"
                                    color="gray40"
                                    style={{ marginBottom: 2 }}
                                >
                                    {w.startedAt.toLocaleDateString("ko-KR", {
                                        year: "numeric",
                                        month: "2-digit",
                                        day: "2-digit",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                    })}
                                </Typography>

                                <StatRow
                                    stats={[
                                        {
                                            value: km.toFixed(2),
                                            unit: "km",
                                            description: "거리",
                                        },
                                        {
                                            value: getRunTime(
                                                w.runTime ?? 0,
                                                "HH:MM:SS_IF_HH_EXISTS"
                                            ),
                                            description: "시간",
                                        },
                                        {
                                            value: getFormattedPace(
                                                w.userDashboardData
                                                    .averagePace ?? 0
                                            ),
                                            description: "페이스",
                                        },
                                        {
                                            value:
                                                w.userDashboardData
                                                    .averageCadence ?? 0,
                                            description: "케이던스",
                                        },
                                    ]}
                                    color="gray20"
                                    style={{ gap: 20 }}
                                />
                            </TouchableOpacity>
                        );
                    })}

                    {!isLoading && !workouts.length && (
                        <View style={{ marginTop: 8 }}>
                            <Typography variant="body3" color="gray40">
                                최근 30일 운동 데이터가 없거나, 권한이 없을 수
                                있습니다.{"\n"}워치에서 고스트러너로 운동을
                                기록한 뒤 다시 확인해 주세요.
                            </Typography>
                        </View>
                    )}
                </ScrollView>

                {workouts.length > 0 && (
                    <Button
                        title="동기화"
                        onPress={syncSelected}
                        theme={selectedWorkout ? "primary" : "ui02"}
                        disabled={!selectedWorkout}
                        block
                        style={{
                            marginHorizontal: 0,
                        }}
                    />
                )}
            </SafeAreaView>

            <RunShot
                title={""}
                ref={runShotRef}
                fileName={"runImage.jpg"}
                telemetries={selectedWorkout?.telemetries ?? []}
                type="thumbnail"
            />
        </>
    );
}
