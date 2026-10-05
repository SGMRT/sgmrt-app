import { SoloRunGetResponse } from "@/src/apis/types/run";
import { getFormattedPace, getRunTime } from "@/src/utils/runUtils";
import { useMemo } from "react";

export interface StatItem {
    description: string;
    value: string | number;
    unit?: string;
}

export function useResultStats(runData: SoloRunGetResponse | undefined) {
    const paceStats = useMemo<StatItem[]>(() => {
        return [
            {
                description: "거리",
                value: (runData?.recordInfo.distance ?? 0).toFixed(2),
                unit: "km",
            },
            {
                description: "평균",
                value: getFormattedPace(runData?.recordInfo.averagePace ?? 0),
            },
            {
                description: "최고",
                value: getFormattedPace(runData?.recordInfo.lowestPace ?? 0),
            },
            {
                description: "최저",
                value: getFormattedPace(runData?.recordInfo.highestPace ?? 0),
            },
        ];
    }, [runData]);

    const courseStats = useMemo<StatItem[]>(() => {
        return [
            {
                description: "전체 거리",
                value: (runData?.courseInfo?.distance ?? 0).toFixed(2),
                unit: "km",
            },
            {
                description: "상승 고도",
                value: runData?.recordInfo.elevationGain ?? 0,
                unit: "m",
            },
            {
                description: "하강 고도",
                value: Math.abs(runData?.recordInfo.elevationLoss ?? 0),
                unit: "m",
            },
        ];
    }, [runData]);

    const runningStats = useMemo<StatItem[]>(() => {
        return [
            {
                description: "시간",
                value: getRunTime(
                    runData?.recordInfo.duration ?? 0,
                    "HH:MM:SS_IF_HH_EXISTS"
                ),
            },
            {
                description: "케이던스",
                value: runData?.recordInfo.cadence ?? 0,
                unit: "spm",
            },
            {
                description: "칼로리",
                value: runData?.recordInfo.calories ?? 0,
                unit: "kcal",
            },
        ];
    }, [runData]);

    /**
     * 지표를 묻는 질문으로 가른다.
     *
     * 예전에는 일곱 개를 한 격자에 순서 없이 늘어놓았다. 기준이 없으니
     * 읽는 사람이 매번 처음부터 훑어야 했고, 세 칸 격자에 일곱 개라
     * 마지막 하나가 혼자 떨어져 줄이 깨졌다.
     *
     * 세 가지 질문으로 가른다. 각 묶음이 둘이나 셋이라 줄도 떨어지지 않는다.
     *
     *   기록      얼마나 달렸나      거리(가장 큰 숫자)·시간·평균 페이스
     *   운동 강도  얼마나 힘들었나    케이던스·심박·칼로리
     *   고도      어떤 길이었나      상승·하강
     *
     * 거리는 여기 넣지 않는다. 화면 맨 위에 혼자 큰 숫자로 서기 때문이다.
     */
    const recordStats = useMemo<StatItem[]>(() => {
        return [
            {
                description: "시간",
                value: getRunTime(
                    runData?.recordInfo.duration ?? 0,
                    "HH:MM:SS_IF_HH_EXISTS"
                ),
            },
            {
                description: "평균 페이스",
                value: getFormattedPace(runData?.recordInfo.averagePace ?? 0),
            },
        ];
    }, [runData]);

    const intensityStats = useMemo<StatItem[]>(() => {
        return [
            {
                description: "케이던스",
                value: runData?.recordInfo.cadence || "--",
                unit: runData?.recordInfo.cadence ? "spm" : undefined,
            },
            {
                // 0 은 "심박이 0" 이 아니라 "기록되지 않음" 이다.
                // 숫자로 두면 측정된 값처럼 읽힌다.
                description: "평균 심박수",
                value: runData?.recordInfo.bpm || "--",
                unit: runData?.recordInfo.bpm ? "bpm" : undefined,
            },
            {
                description: "칼로리",
                value: runData?.recordInfo.calories ?? 0,
                unit: "kcal",
            },
        ];
    }, [runData]);

    const terrainStats = useMemo<StatItem[]>(() => {
        return [
            {
                description: "상승 고도",
                value: runData?.recordInfo.elevationGain ?? 0,
                unit: "m",
            },
            {
                description: "하강 고도",
                value: Math.abs(runData?.recordInfo.elevationLoss ?? 0),
                unit: "m",
            },
        ];
    }, [runData]);

    const captureStats = useMemo<StatItem[]>(() => {
        return [
            {
                description: "시간",
                value: getRunTime(
                    runData?.recordInfo.duration ?? 0,
                    "HH:MM:SS"
                ),
            },
            {
                description: "평균 페이스",
                value: getFormattedPace(runData?.recordInfo.averagePace ?? 0),
            },
            {
                description: "케이던스(spm)",
                value:
                    (runData?.recordInfo.cadence ?? 0) > 0
                        ? Math.round(runData?.recordInfo.cadence ?? 0)
                        : "--",
            },
            {
                description: "칼로리(kcal)",
                value: runData?.recordInfo.calories ?? 0,
            },
            {
                description: "평균 심박수",
                value: runData?.recordInfo.bpm ?? "--",
            },
            {
                description: "고도 상승",
                value:
                    (runData?.recordInfo.elevationGain ?? 0).toString() + "m",
            },
        ];
    }, [runData]);

    return {
        paceStats,
        courseStats,
        runningStats,
        recordStats,
        intensityStats,
        terrainStats,
        captureStats,
    };
}
