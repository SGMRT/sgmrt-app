import {
    EventEmitter,
    EventSubscription,
    NativeModule,
    requireNativeModule,
} from "expo-modules-core";

/** 워치가 알리는 운동 상태 */
export type WatchState = "running" | "paused" | "ended" | "error";

/** 워치에서 누른 조작 */
export type WatchControlAction = "pause" | "resume" | "stop";

/** 폰이 워치 화면에 보내는 값. 폰이 시작한 러닝은 워치가 이 값을 그대로 보여 준다. */
export type WatchSyncPayload = {
    distanceM: number;
    elapsedSec: number;
    paceSecPerKm: number | null;
    paused: boolean;
};

type WatchEventMap = {
    heartRate: (event: { bpm: number; ts?: string | null }) => void;
    watchState: (event: {
        state: WatchState;
        reason?: string | null;
        ts?: string | null;
    }) => void;
    watchControl: (event: {
        action: WatchControlAction;
        ts?: string | null;
    }) => void;
};

declare class ExpoWatchModule extends NativeModule<WatchEventMap> {
    startWatchWorkout(): Promise<"started" | "unavailable">;
    pauseWatch(eventTs?: string): boolean;
    resumeWatch(eventTs?: string): boolean;
    stopWatch(eventTs?: string): boolean;
    syncWatch(payload: WatchSyncPayload): void;
}

const Native = requireNativeModule<ExpoWatchModule>("ExpoWatchModule");
const emitter = new EventEmitter<WatchEventMap>(Native);

export const nowIso = () => new Date().toISOString();

/**
 * 워치 앱을 띄워 러닝을 시작하게 한다.
 *
 * 짝지은 워치나 워치 앱이 없으면 "unavailable" 이다. 오류가 아니므로 던지지 않는다.
 * 워치를 깨우지 못한 진짜 실패만 던진다.
 */
export function startWatchWorkout(): Promise<"started" | "unavailable"> {
    return Native.startWatchWorkout();
}

/** 워치에 명령을 보낸다. 워치가 없으면 아무것도 하지 않고 false 를 돌려준다. */
export function pauseWatch(eventTs: string = nowIso()): boolean {
    return Native.pauseWatch(eventTs);
}
export function resumeWatch(eventTs: string = nowIso()): boolean {
    return Native.resumeWatch(eventTs);
}
export function stopWatch(eventTs: string = nowIso()): boolean {
    return Native.stopWatch(eventTs);
}

/** 워치 화면 값을 맞춘다. 워치가 바로 받을 수 없으면 버린다(다음 값이 곧 간다). */
export function syncWatch(payload: WatchSyncPayload): void {
    Native.syncWatch(payload);
}

export function onHeartRate(
    cb: (bpm: number, ts: string | null) => void
): EventSubscription {
    return emitter.addListener("heartRate", (event) => {
        const bpm =
            typeof event?.bpm === "number" && Number.isFinite(event.bpm)
                ? event.bpm
                : 0;
        cb(bpm, typeof event?.ts === "string" ? event.ts : null);
    });
}

export function onWatchState(
    cb: (state: WatchState, reason: string | null) => void
): EventSubscription {
    return emitter.addListener("watchState", (event) => {
        cb(event.state, event.reason ?? null);
    });
}

export function onWatchControl(
    cb: (action: WatchControlAction) => void
): EventSubscription {
    return emitter.addListener("watchControl", (event) => {
        if (
            event?.action === "pause" ||
            event?.action === "resume" ||
            event?.action === "stop"
        ) {
            cb(event.action);
        }
    });
}
