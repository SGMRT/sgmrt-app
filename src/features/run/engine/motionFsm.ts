/**
 * 이동 상태 FSM — STATIONARY / WALKING / RUNNING
 *
 * 히스테리시스(비대칭 임계값 + 연속 픽스 확정)로 상태 채터링을 막고,
 * 임계값을 보고 accuracy에 비례 스케일해 저품질 GPS에서의
 * 유령 이동(정지 중 WALKING 오판)을 차단한다.
 *
 * 증거 우선순위:
 * 1. 페도미터 (러너는 이동 시 반드시 스텝이 발생) — 0과 null(데이터 없음)을 구분
 * 2. Doppler 속도 (유효 시) — 정지 탈출에도 쓴다. 정지 중 ZUPT가 KF 속도를
 *    0에 묶으므로 KF 속도만으로는 탈출을 못 한다 (SA-10)
 * 3. KF 필터 속도 (지연이 있으므로 보조)
 */

import type { MotionConfig } from "./config";
import type { FsmState } from "./types";

export interface FsmInput {
    /** KF 필터 속도 크기 (m/s) */
    kfSpeedMps: number;
    /** Doppler 속도 (m/s), 무효면 null */
    dopplerSpeedMps: number | null;
    /** 최근 raw 위치 spread (m) */
    spreadM: number;
    /** raw 위치 윈도우 양끝 변위 (m) — ZUPT 무관한 이동 증거 */
    windowDisplacementM: number;
    /** 보고 accuracy (m), 없으면 null */
    accuracyM: number | null;
    /** 구간 스텝: null=데이터 없음, 0=스텝 없음 */
    deltaSteps: number | null;
    dtMs: number;
}

export function createFsmState(): FsmState {
    return {
        current: "STATIONARY",
        candidate: null,
        candidateStreak: 0,
        stepQuietMs: null,
    };
}

/** 저품질 GPS일수록 속도 임계값을 올려 노이즈 유발 오판을 줄인다 */
function accuracySpeedScale(accuracyM: number | null): number {
    if (accuracyM == null) return 1;
    return Math.min(3, Math.max(1, accuracyM / 10));
}

/**
 * 무스텝 지속 시간 갱신 (null=페도미터 데이터 없음은 추적 불가)
 * FSM과 엔진(페도미터 ZUPT)이 같은 정의를 공유한다.
 */
export function nextStepQuietMs(
    prev: number | null,
    deltaSteps: number | null,
    dtMs: number
): number | null {
    if (deltaSteps == null) return prev;
    if (deltaSteps > 0) return 0;
    return (prev ?? 0) + dtMs;
}

export function fsmStep(
    state: FsmState,
    input: FsmInput,
    config: MotionConfig
): FsmState {
    const {
        kfSpeedMps,
        dopplerSpeedMps,
        spreadM,
        windowDisplacementM,
        accuracyM,
        deltaSteps,
        dtMs,
    } = input;

    // --- 스텝 정적 시간 추적 ---
    const stepQuietMs = nextStepQuietMs(state.stepQuietMs, deltaSteps, dtMs);

    const scale = accuracySpeedScale(accuracyM);
    const enterSpeed = config.stationaryEnterSpeedMps * scale;
    const exitSpeed = config.stationaryExitSpeedMps * scale;
    const spreadThreshold = Math.max(
        config.spreadBaseM,
        config.spreadAccuracyScale * (accuracyM ?? 10)
    );
    // ZUPT 무관한 이동 증거: 정지 시 변위는 노이즈에 갇히고 이동 시엔 커진다
    const exitDisplacementM = Math.max(
        config.stationaryExitDisplacementFloorM,
        config.stationaryExitDisplacementAccuracyScale * (accuracyM ?? 10)
    );
    const displacementMoving = windowDisplacementM > exitDisplacementM;

    // --- 정지 판정 증거 ---
    const dopplerQuiet =
        dopplerSpeedMps == null || dopplerSpeedMps < config.stationaryEnterSpeedMps;
    const spreadQuiet = spreadM < spreadThreshold;
    const stepsQuiet = stepQuietMs != null && stepQuietMs >= config.stepQuietMs;
    const stepsUnavailable = stepQuietMs == null;

    // 스텝 데이터가 있으면 "무스텝 지속"이 주 증거 — 러너는 이동 시 반드시
    // 스텝이 발생하므로 GPS spread(저품질에서 노이즈)는 요구하지 않는다.
    // KF 속도 가드(느슨)가 차량 등 무스텝 이동을 차단한다.
    // 스텝 데이터가 없으면 KF 속도 + spread로 폴백.
    // 변위 veto는 스텝 폴백 경로에만 적용한다: 페도미터 침묵은 그 자체로
    // 강한 정지 증거이며(감속 꼬리의 변위는 무시 가능), 오진입해도
    // 변위 기반 탈출이 즉시 복구한다. 스텝 데이터가 없을 때만 변위로
    // "이동 중 오진입"(예: 갭 재초기화 후 KF 속도 0)을 차단한다.
    const stationaryEvidence =
        dopplerQuiet &&
        (stepsQuiet
            ? kfSpeedMps <
              Math.max(enterSpeed, config.quietStepsSpeedGuardMps)
            : stepsUnavailable &&
              spreadQuiet &&
              !displacementMoving &&
              kfSpeedMps < enterSpeed);

    const stepMoving = deltaSteps != null && deltaSteps > 0;
    // 정지 중에는 ZUPT가 KF 속도 분산을 거의 0으로 줄여서 Doppler 갱신이
    // 속도를 못 올린다. 그래서 KF 속도와 변위(accuracy에 비례해 커짐)만 보면
    // 걸음 데이터가 없는 저품질 GPS에서 느린 이동이 정지에 갇힌다. Doppler는
    // ZUPT와 무관한 독립 증거라 탈출 증거로 같이 쓴다 (SA-10, 실기록 1,533개 중
    // 76개가 이동 시간의 20% 넘게 정지로 판정됐다)
    // 고 accuracy 환경에서 exitSpeed 과도 상승으로 느린 걷기가 고착되지 않도록
    // dopplerExitMaxSpeedMps로 상한을 두고, 반대로 무스텝 확정 시에는
    // 도심 멀티패스 스파이크를 막기 위해 quietStepsSpeedGuardMps를 적용한다.
    const dopplerExitSpeed = Math.min(exitSpeed, config.dopplerExitMaxSpeedMps);
    const effectiveDopplerExitSpeed = stepsQuiet
        ? Math.max(dopplerExitSpeed, config.quietStepsSpeedGuardMps)
        : dopplerExitSpeed;
    const dopplerMoving =
        dopplerSpeedMps != null && dopplerSpeedMps > effectiveDopplerExitSpeed;

    // --- 목표 상태 결정 ---
    let desired: FsmState["current"] = state.current;
    let requiredStreak = 0;

    if (state.current === "STATIONARY") {
        if (stepMoving) {
            // 스텝은 이동의 확실한 증거 — 즉시 탈출 (출발 감지 지연 최소화)
            desired = "WALKING";
            requiredStreak = 1;
        } else if (
            kfSpeedMps > exitSpeed ||
            displacementMoving ||
            dopplerMoving
        ) {
            desired = "WALKING";
            requiredStreak = config.stationaryExitStreak;
        }
    } else {
        if (stationaryEvidence) {
            desired = "STATIONARY";
            requiredStreak = config.stationaryConfirmStreak;
        } else if (
            state.current === "WALKING" &&
            kfSpeedMps > config.runningEnterSpeedMps
        ) {
            desired = "RUNNING";
            requiredStreak = config.gaitConfirmStreak;
        } else if (
            state.current === "RUNNING" &&
            kfSpeedMps < config.runningExitSpeedMps
        ) {
            desired = "WALKING";
            requiredStreak = config.gaitConfirmStreak;
        }
    }

    // --- 후보 스트릭 확정 ---
    if (desired === state.current) {
        return {
            current: state.current,
            candidate: null,
            candidateStreak: 0,
            stepQuietMs,
        };
    }

    const candidateStreak =
        state.candidate === desired ? state.candidateStreak + 1 : 1;

    if (candidateStreak >= requiredStreak) {
        return {
            current: desired,
            candidate: null,
            candidateStreak: 0,
            stepQuietMs,
        };
    }

    return {
        current: state.current,
        candidate: desired,
        candidateStreak,
        stepQuietMs,
    };
}
