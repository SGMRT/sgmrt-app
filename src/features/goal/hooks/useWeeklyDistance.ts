import { getRuns } from "@/src/apis";
import { RunResponse } from "@/src/apis/types/run";
import { endOfWeek, startOfWeek } from "@/src/utils/formatDate";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

/**
 * 한 번에 다 못 받을 때 더 받아 오는 횟수의 상한.
 *
 * 서버가 커서 페이지네이션으로 주므로 전량을 받으려면 끝까지 돌아야 한다.
 * 한 주에 러닝이 몇 건이나 되겠냐 싶지만, 커서가 제자리를 돌거나 서버가
 * 빈 페이지를 끝없이 주는 경우에 화면이 멈추지 않아야 한다.
 * 한 페이지가 열 건이라 해도 다섯 바퀴면 주 50건이고, 그보다 많이 달린
 * 주의 합계가 조금 모자라게 나오는 것이 앱이 멈추는 것보다 낫다.
 */
const MAX_PAGES = 5;

export interface WeeklyDistance {
    /** 이번 주에 달린 거리의 합(km). */
    distanceKm: number;
    /** 이번 주에 달린 횟수. */
    runCount: number;
    /** 이번 주가 끝나기까지 남은 날. 오늘을 셈에 넣으므로 일요일이면 1 이다. */
    daysLeft: number;
    isLoading: boolean;
}

/**
 * 이번 주에 달린 거리.
 *
 * 서버에 기간 합계를 내 주는 API 가 없다. 기간으로 거른 러닝 목록을 받아
 * 여기서 더한다. 합계를 서버가 내 주면 이 훅의 속만 바꾸면 되도록,
 * 밖으로는 숫자만 내보낸다.
 */
export function useWeeklyDistance(): WeeklyDistance {
    /**
     * 주의 경계는 날짜가 바뀔 때까지 같은 값이라야 한다.
     *
     * `new Date()` 를 질의 키에 그대로 넣으면 밀리초가 매번 달라 캐시가
     * 한 번도 맞지 않고, 화면이 다시 그려질 때마다 서버를 부른다.
     * 0시와 24시로 끊은 값은 그 날 하루 동안 변하지 않는다.
     */
    const { startEpoch, endEpoch, daysLeft } = useMemo(() => {
        const now = new Date();
        const end = endOfWeek(now);
        return {
            startEpoch: startOfWeek(now).getTime(),
            endEpoch: end.getTime(),
            // 오늘을 셈에 넣는다. 일요일에 "0일 남음" 이라고 하면
            // 아직 달릴 수 있는 하루가 이미 지난 것처럼 읽힌다.
            daysLeft: Math.ceil((end.getTime() - now.getTime()) / 86_400_000),
        };
    }, []);

    const { data, isLoading } = useQuery({
        queryKey: ["weekly-runs", startEpoch, endEpoch],
        queryFn: async () => {
            const runs: RunResponse[] = [];
            let cursorRunningId: number | null = null;
            let cursorStartedAt: number | null = null;

            for (let page = 0; page < MAX_PAGES; page += 1) {
                const got: RunResponse[] = await getRuns({
                    filteredBy: "DATE",
                    startEpoch,
                    endEpoch,
                    cursorRunningId,
                    cursorStartedAt,
                    cursorCourseName: null,
                });
                if (got.length === 0) break;

                const last = got[got.length - 1];
                // 커서가 제자리를 돌면 같은 페이지가 끝없이 온다
                if (last.runningId === cursorRunningId) break;

                runs.push(...got);
                cursorRunningId = last.runningId;
                cursorStartedAt = last.startedAt;
            }

            // 페이지가 겹쳐 올 수 있다. 같은 러닝을 두 번 더하면
            // 달리지 않은 거리가 목표에 채워진다.
            const unique = new Map(runs.map((run) => [run.runningId, run]));
            return [...unique.values()];
        },
    });

    const runs = data ?? [];

    return {
        distanceKm: runs.reduce((sum, run) => sum + run.recordInfo.distance, 0),
        runCount: runs.length,
        daysLeft,
        isLoading,
    };
}
