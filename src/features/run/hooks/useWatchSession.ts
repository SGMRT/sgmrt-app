import {
    nowIso,
    onWatchControl,
    pauseWatch,
    resumeWatch,
    startWatchWorkout,
    stopWatch,
    syncWatch,
    WatchControlAction,
} from "@/modules/expo-watch-module";
import { captureError, ERROR_PRIORITY } from "@/src/utils/sentryTools";
import { useEffect, useRef } from "react";
import { RunContext } from "../context/context";
import { getElapsedMs } from "../context/time";
import { RunStatus } from "../types";

/** 폰 값을 워치 화면에 보내는 간격 */
export const WATCH_SYNC_INTERVAL_MS = 2000;

const isMoving = (s: RunStatus) => s === "RUNNING" || s === "RUNNING_EXTENDED";
const isHalted = (s: RunStatus) =>
    s === "PAUSED_USER" ||
    s === "PAUSED_OFFCOURSE" ||
    s === "COMPLETION_PENDING";

/**
 * 폰 러닝에 애플워치를 붙인다.
 *
 * - 러닝이 시작되면 워치 앱을 띄운다. 워치가 없으면 조용히 빠진다.
 * - 일시정지·재개·종료를 워치에 알리고, 거리·시간·페이스를 주기적으로 보내
 *   워치가 폰과 같은 숫자를 보여 주게 한다.
 *
 * 심박은 useSensors 가 받는다.
 */
export function useWatchSession(context: RunContext) {
    const prevStatus = useRef<RunStatus>("IDLE");
    /** 이번 러닝에 워치가 붙었는가 */
    const linked = useRef(false);
    const contextRef = useRef(context);
    contextRef.current = context;

    useEffect(() => {
        const prev = prevStatus.current;
        const curr = context.status;
        prevStatus.current = curr;

        if ((prev === "IDLE" || prev === "READY") && isMoving(curr)) {
            linked.current = false;
            startWatchWorkout()
                .then((result) => {
                    linked.current = result === "started";
                })
                .catch((e) => {
                    captureError(
                        "watch.start",
                        e,
                        { status: curr },
                        { where: "watch" },
                        ERROR_PRIORITY.LOW
                    );
                });
            return;
        }

        if (!linked.current) return;
        const ts = nowIso();
        if (curr === "STOPPED") {
            stopWatch(ts);
            linked.current = false;
        } else if (isMoving(curr) && isHalted(prev)) {
            resumeWatch(ts);
        } else if (isHalted(curr) && !isHalted(prev)) {
            pauseWatch(ts);
        }
        sendSync(contextRef.current);
    }, [context.status]);

    const shouldSync = isMoving(context.status) || isHalted(context.status);
    useEffect(() => {
        if (!shouldSync) return;
        const timer = setInterval(() => {
            if (linked.current) sendSync(contextRef.current);
        }, WATCH_SYNC_INTERVAL_MS);
        return () => clearInterval(timer);
    }, [shouldSync]);
}

function sendSync(context: RunContext) {
    const elapsedMs = getElapsedMs(
        context.liveActivity.startedAtMs ?? 0,
        context.liveActivity.pausedAtMs ?? null,
        Date.now()
    );
    syncWatch({
        distanceM: context.stats.totalDistanceM,
        elapsedSec: Math.round(elapsedMs / 1000),
        paceSecPerKm: context.stats.currentPaceSecPerKm,
        paused: isHalted(context.status),
    });
}

export interface WatchControlHandlers {
    onPause: () => void;
    onResume: () => void;
    onStop: () => void;
}

/**
 * 워치에서 누른 일시정지·재개·종료를 받는다.
 *
 * 종료는 화면마다 저장 흐름이 달라 화면이 정한다.
 */
export function useWatchControl(handlers: WatchControlHandlers) {
    const ref = useRef(handlers);
    ref.current = handlers;

    useEffect(() => {
        const route: Record<WatchControlAction, () => void> = {
            pause: () => ref.current.onPause(),
            resume: () => ref.current.onResume(),
            stop: () => ref.current.onStop(),
        };
        const sub = onWatchControl((action) => route[action]());
        return () => sub.remove();
    }, []);
}
