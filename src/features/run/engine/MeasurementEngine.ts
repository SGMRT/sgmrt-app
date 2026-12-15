/**
 * v3 측정 엔진 — 순수 결정론적 단일 소유권 파이프라인
 *
 * (state, fix) → { state', snapshot } 순수 함수. 모든 총량(거리/이동시간/
 * 고도)은 엔진이 소유하고 누적값으로 방출하므로, 다운스트림이 샘플을
 * 드롭해도 유실은 구조적으로 불가능하다 (v2 델타 소모 구조의 근본 해결).
 *
 * 흐름: ENU 투영 → 물리 게이트 → 갭 처리 → KF(위치+Doppler) → FSM →
 *       ZUPT/속도 적분(사다리꼴) → 페이스 윈도우 → 고도 → 스냅샷
 */

import { ENGINE_CONFIG, EngineConfig } from "./config";
import { fromEnu, toEnu } from "./enu";
import { evaluateGate } from "./gates";
import {
    kfInit,
    kfPosition,
    kfPredict,
    kfResetVelocityUncertainty,
    kfSpeed,
    kfUpdateAlongTrackSpeed,
    kfUpdatePosition,
    kfUpdateVelocityVector,
    kfZupt,
} from "./kalman";
import { createFsmState, fsmStep, nextStepQuietMs } from "./motionFsm";
import { createElevationState, elevationStep } from "./elevation";
import { createPaceState, paceStep } from "./paceWindow";
import type {
    DopplerBiasState,
    EngineSnapshot,
    EngineState,
    EngineStepResult,
    KalmanState,
    RawFix,
} from "./types";

const DEG_TO_RAD = Math.PI / 180;

export function createEngineState(
    config: EngineConfig = ENGINE_CONFIG
): EngineState {
    return {
        config,
        anchor: null,
        kf: null,
        lastFixTimestampMs: 0,
        lastFilteredSpeedMps: 0,
        gateAnchor: null,
        consecutiveRejects: 0,
        dopplerBias: null,
        rawPosWindow: [],
        fsm: createFsmState(),
        pace: createPaceState(),
        elevation: createElevationState(),
        totalDistanceM: 0,
        movingTimeMs: 0,
        lastSnapshot: null,
    };
}

/** Doppler가 유효하면 초기 속도벡터로 사용 */
function initialVelocity(fix: RawFix): [number, number] {
    if (
        fix.speedMps != null &&
        fix.speedMps > 0 &&
        fix.courseDeg != null &&
        fix.courseDeg >= 0
    ) {
        const rad = fix.courseDeg * DEG_TO_RAD;
        return [fix.speedMps * Math.sin(rad), fix.speedMps * Math.cos(rad)];
    }
    return [0, 0];
}

function initKalman(
    x: number,
    y: number,
    fix: RawFix,
    config: EngineConfig
): KalmanState {
    const posSigma = Math.max(
        fix.accuracyM ?? config.kf.initPosSigmaFloorM,
        config.kf.initPosSigmaFloorM
    );
    return kfInit(x, y, posSigma, config.kf.initVelSigmaMps, initialVelocity(fix));
}

/** 최근 raw 위치들의 spread (중심점에서의 평균 거리, m) */
function calcSpread(window: { x: number; y: number }[]): number {
    if (window.length < 2) return 0;
    let cx = 0;
    let cy = 0;
    for (const p of window) {
        cx += p.x;
        cy += p.y;
    }
    cx /= window.length;
    cy /= window.length;
    let total = 0;
    for (const p of window) {
        total += Math.hypot(p.x - cx, p.y - cy);
    }
    return total / window.length;
}

function confidenceOf(accuracyM: number | null, config: EngineConfig): number {
    if (accuracyM == null) return 0.5;
    return Math.min(
        1,
        Math.max(0, 1 - accuracyM / config.gates.hardAccuracyM)
    );
}

/**
 * 현재 추적된 Doppler 보정 비율 (1 = 보정 없음)
 * 워밍업 미달·데드밴드 이내면 1을 반환한다.
 */
function dopplerBiasRatio(
    bias: DopplerBiasState | null,
    config: EngineConfig
): number {
    const cfg = config.kf;
    if (bias == null || bias.samples < cfg.dopplerBiasMinSamples) return 1;
    if (bias.ewmaDopplerMps < cfg.dopplerBiasMinSpeedMps) return 1;
    const raw = bias.ewmaImpliedMps / bias.ewmaDopplerMps;
    const clamped = Math.min(
        1 + cfg.dopplerBiasClampRatio,
        Math.max(1 - cfg.dopplerBiasClampRatio, raw)
    );
    return Math.abs(clamped - 1) <= cfg.dopplerBiasDeadband ? 1 : clamped;
}

/**
 * 이동 중 저노이즈 픽스에서 편향 추적기 갱신 (느린 EWMA)
 *
 * 함의 속도는 위치 노이즈에 위로 편향되고 그 크기가 노이즈 수준과
 * 픽스 주기에 의존하므로, accuracy·dt가 좋은 픽스에서만 샘플링한다
 * (그 외 구간에서는 보정 없이 기존 Doppler 신뢰를 유지).
 */
function updateDopplerBias(
    bias: DopplerBiasState | null,
    impliedSpeedMps: number,
    dopplerSpeedMps: number,
    dtSec: number,
    accuracyM: number | null,
    config: EngineConfig
): DopplerBiasState | null {
    const cfg = config.kf;
    if (
        dopplerSpeedMps < cfg.dopplerBiasMinSpeedMps ||
        impliedSpeedMps < cfg.dopplerBiasMinSpeedMps ||
        accuracyM == null ||
        accuracyM > cfg.dopplerBiasMaxAccuracyM ||
        dtSec < cfg.dopplerBiasMinDtSec ||
        dtSec > cfg.dopplerBiasMaxDtSec
    ) {
        return bias;
    }
    if (bias == null) {
        return {
            ewmaImpliedMps: impliedSpeedMps,
            ewmaDopplerMps: dopplerSpeedMps,
            samples: 1,
        };
    }
    const alpha = Math.min(1, dtSec / cfg.dopplerBiasTauSec);
    return {
        ewmaImpliedMps:
            bias.ewmaImpliedMps + alpha * (impliedSpeedMps - bias.ewmaImpliedMps),
        ewmaDopplerMps:
            bias.ewmaDopplerMps + alpha * (dopplerSpeedMps - bias.ewmaDopplerMps),
        samples: bias.samples + 1,
    };
}

function buildSnapshot(
    state: EngineState,
    fix: RawFix,
    deltaDistanceM: number,
    gapBridgedM?: number
): EngineSnapshot {
    const config = state.config;
    const kf = state.kf as KalmanState;
    const anchor = state.anchor as { latitude: number; longitude: number };
    const filtered = fromEnu(anchor.latitude, anchor.longitude, kfPosition(kf));
    return {
        timestampMs: fix.timestampMs,
        totalDistanceM: state.totalDistanceM,
        movingTimeMs: state.movingTimeMs,
        deltaDistanceM,
        currentPaceSecPerKm: state.pace.lastPaceSecPerKm,
        motionState: state.fsm.current,
        speedMps: state.fsm.current === "STATIONARY" ? 0 : kfSpeed(kf),
        filteredLatitude: filtered.latitude,
        filteredLongitude: filtered.longitude,
        gainM: state.elevation.gainM,
        lossM: state.elevation.lossM,
        confidence: confidenceOf(fix.accuracyM, config),
        ...(gapBridgedM != null ? { gapBridgedM } : {}),
    };
}

/**
 * 첫 픽스 또는 재초기화: 새 위치를 기준으로 모든 추적 상태를 재설정
 *
 * @param resetElevationChain 고도 비교 체인 리셋 여부.
 *   연속 거부 재초기화는 직전 픽스들이 물리적으로 불가능한 쓰레기였다는
 *   뜻이므로 고도도 신뢰하지 않고 체인을 끊는다 (dz 커밋 없이 재기준).
 *   갭(신호 유실) 재초기화는 실제 고도 변화(터널 등)를 보존하기 위해
 *   체인을 유지한다.
 */
function initializeAt(
    state: EngineState,
    fix: RawFix,
    preserveTotals: boolean,
    resetElevationChain: boolean
): EngineState {
    const config = state.config;
    const anchor = { latitude: fix.latitude, longitude: fix.longitude };
    return {
        ...state,
        anchor,
        kf: initKalman(0, 0, fix, config),
        lastFixTimestampMs: fix.timestampMs,
        lastFilteredSpeedMps: 0,
        gateAnchor: {
            x: 0,
            y: 0,
            timestampMs: fix.timestampMs,
            impliedSpeedMps: 0,
        },
        consecutiveRejects: 0,
        rawPosWindow: [{ x: 0, y: 0 }],
        fsm: { ...state.fsm, candidate: null, candidateStreak: 0 },
        elevation: resetElevationChain
            ? { ...state.elevation, lastAltitudeM: fix.altitudeM ?? null }
            : elevationStep(
                  state.elevation,
                  fix.altitudeM,
                  config.elevation.commitThresholdM
              ),
        totalDistanceM: preserveTotals ? state.totalDistanceM : 0,
        movingTimeMs: preserveTotals ? state.movingTimeMs : 0,
    };
}

export function engineStep(
    state: EngineState,
    fix: RawFix
): EngineStepResult {
    const config = state.config;

    // ---------- 초기화 (첫 유효 픽스) ----------
    if (state.anchor === null || state.kf === null) {
        if (
            fix.accuracyM != null &&
            fix.accuracyM > config.gates.hardAccuracyM
        ) {
            return { state, snapshot: null, rejected: "accuracy" };
        }
        if (
            !Number.isFinite(fix.latitude) ||
            !Number.isFinite(fix.longitude) ||
            !Number.isFinite(fix.timestampMs)
        ) {
            return { state, snapshot: null, rejected: "invalid" };
        }
        const next = initializeAt(state, fix, false, false);
        const snapshot = buildSnapshot(next, fix, 0);
        return {
            state: { ...next, lastSnapshot: snapshot },
            snapshot,
        };
    }

    const anchor = state.anchor;
    const enu = toEnu(
        anchor.latitude,
        anchor.longitude,
        fix.latitude,
        fix.longitude
    );

    // ---------- 물리 게이트 ----------
    const verdict = evaluateGate(
        state.gateAnchor,
        enu.x,
        enu.y,
        fix.timestampMs,
        fix.accuracyM,
        config.gates
    );

    if (verdict.action === "reject") {
        if (!verdict.countsTowardReinit) {
            return { state, snapshot: null, rejected: verdict.reason };
        }
        const consecutiveRejects = state.consecutiveRejects + 1;
        if (consecutiveRejects < config.gates.rejectsBeforeReinit) {
            return {
                state: { ...state, consecutiveRejects },
                snapshot: null,
                rejected: verdict.reason,
            };
        }
        // 연속 거부 → 현재 픽스를 새 앵커로 수용 (거리 인정 없음, 데드엔드 방지)
        const next = initializeAt(state, fix, true, true);
        const snapshot = buildSnapshot(next, fix, 0);
        return {
            state: { ...next, lastSnapshot: snapshot },
            snapshot,
            reinitialized: true,
        };
    }

    const dtSec = verdict.dtSec;
    const dtMs = dtSec * 1000;

    // ---------- 신호 유실 갭: 재초기화 + 직선 보간 인정 ----------
    if (dtSec > config.gates.gapReinitSec) {
        const kfPos = kfPosition(state.kf);
        const straightM = Math.hypot(enu.x - kfPos.x, enu.y - kfPos.y);
        const bridgedM = Math.min(
            straightM,
            config.gates.maxSpeedMps * dtSec
        );

        const afterInit = initializeAt(state, fix, true, false);
        const next: EngineState = {
            ...afterInit,
            totalDistanceM: afterInit.totalDistanceM + bridgedM,
            movingTimeMs: afterInit.movingTimeMs + dtMs,
            // 갭 페이스: 해당 구간 단독으로 창 재시작 (dtMs > windowMs → 자동 클리어)
            pace: paceStep(
                state.pace,
                bridgedM,
                dtMs,
                fix.timestampMs,
                config.pace
            ),
        };
        const snapshot = buildSnapshot(next, fix, bridgedM, bridgedM);
        return {
            state: { ...next, lastSnapshot: snapshot },
            snapshot,
            reinitialized: true,
        };
    }

    // ---------- 칼만필터 ----------
    const qDensity =
        config.kf.processNoiseDensity *
        (state.fsm.current === "STATIONARY"
            ? config.kf.stationaryProcessFactor
            : 1);

    let kf = kfPredict(state.kf, dtSec, qDensity);

    const posSigma =
        Math.min(
            config.kf.accuracyCeilM,
            Math.max(config.kf.accuracyFloorM, fix.accuracyM ?? 10)
        ) * config.kf.accuracyToSigmaScale;
    kf = kfUpdatePosition(kf, enu.x, enu.y, posSigma);

    // Doppler 융합 — 지속 편향이 추적되면 좌표 기준으로 되보정한다
    const doppler = fix.speedMps != null && fix.speedMps >= 0 ? fix.speedMps : null;
    const biasRatio = dopplerBiasRatio(state.dopplerBias, config);
    const biasSigmaScale = 1 + 2 * Math.abs(biasRatio - 1);
    if (doppler != null) {
        const corrected = doppler * biasRatio;
        if (doppler >= config.kf.dopplerMinSpeedMps) {
            if (fix.courseDeg != null && fix.courseDeg >= 0) {
                const rad = fix.courseDeg * DEG_TO_RAD;
                kf = kfUpdateVelocityVector(
                    kf,
                    corrected * Math.sin(rad),
                    corrected * Math.cos(rad),
                    config.kf.dopplerSigmaMps * biasSigmaScale
                );
            } else if (kfSpeed(kf) >= config.kf.alongTrackMinEstSpeedMps) {
                kf = kfUpdateAlongTrackSpeed(
                    kf,
                    corrected,
                    config.kf.alongTrackSigmaMps * biasSigmaScale
                );
            }
        } else if (kfSpeed(kf) >= config.kf.alongTrackMinEstSpeedMps) {
            // 저속 Doppler(0 포함)는 방향 정보가 없어도 감속 증거로 크게 유효
            kf = kfUpdateAlongTrackSpeed(
                kf,
                corrected,
                config.kf.alongTrackSigmaMps
            );
        }
    } else {
        // Doppler 부재 시: 살아있는 페도미터의 무스텝 지속은 보행자 속도≈0의
        // 증거 — 위치만으로는 느린 KF 감속을 의사측정으로 가속한다
        const quietMs = nextStepQuietMs(
            state.fsm.stepQuietMs,
            fix.deltaSteps,
            dtMs
        );
        if (
            quietMs != null &&
            quietMs >= config.kf.pedometerZuptQuietMs &&
            kfSpeed(kf) >= config.kf.alongTrackMinEstSpeedMps
        ) {
            kf = kfUpdateAlongTrackSpeed(
                kf,
                0,
                config.kf.pedometerZuptSigmaMps
            );
        }
    }

    // ---------- 이동 상태 분류 ----------
    const rawPosWindow = [...state.rawPosWindow, { x: enu.x, y: enu.y }];
    while (rawPosWindow.length > config.motion.spreadWindowSize) {
        rawPosWindow.shift();
    }
    const spreadM = calcSpread(rawPosWindow);
    const windowDisplacementM =
        rawPosWindow.length >= 2
            ? Math.hypot(
                  rawPosWindow[rawPosWindow.length - 1].x - rawPosWindow[0].x,
                  rawPosWindow[rawPosWindow.length - 1].y - rawPosWindow[0].y
              )
            : 0;

    const fsm = fsmStep(
        state.fsm,
        {
            kfSpeedMps: kfSpeed(kf),
            dopplerSpeedMps: doppler,
            spreadM,
            windowDisplacementM,
            accuracyM: fix.accuracyM,
            deltaSteps: fix.deltaSteps,
            dtMs,
        },
        config.motion
    );

    // 정지 탈출: ZUPT로 붕괴된 속도 분산을 복원해 빠른 재수렴 보장
    if (state.fsm.current === "STATIONARY" && fsm.current !== "STATIONARY") {
        kf = kfResetVelocityUncertainty(kf, config.kf.initVelSigmaMps);
    }

    // ---------- ZUPT + 거리 적분 (사다리꼴) ----------
    let deltaDistanceM = 0;
    let filteredSpeedMps = 0;
    let movingTimeMs = state.movingTimeMs;

    if (fsm.current === "STATIONARY") {
        kf = kfZupt(kf, config.kf.zuptSigmaMps);
    } else if (fsm.candidate === "STATIONARY") {
        // 정지 증거가 쌓이는 중: 적분을 유예하고 소프트 ZUPT로 속도 잔류 제거.
        // 후보가 무효화되면(실제 이동) 해당 1~2픽스 거리만 잃는다 — 유령 거리
        // 수십 미터와의 트레이드오프에서 압도적으로 유리.
        kf = kfZupt(kf, config.kf.candidateZuptSigmaMps);
    } else {
        const vNow = kfSpeed(kf);
        filteredSpeedMps =
            vNow >= config.distance.minIntegrationSpeedMps ? vNow : 0;
        const vPrev = state.lastFilteredSpeedMps;
        // 정지/초기화 직후(vPrev=0)는 이미 진행 중인 이동이므로 직사각 적분
        deltaDistanceM =
            vPrev === 0
                ? filteredSpeedMps * dtSec
                : 0.5 * (vPrev + filteredSpeedMps) * dtSec;
        movingTimeMs += dtMs;
    }

    // ---------- 페이스/고도/총량 ----------
    const next: EngineState = {
        ...state,
        kf,
        lastFixTimestampMs: fix.timestampMs,
        lastFilteredSpeedMps: filteredSpeedMps,
        gateAnchor: {
            x: enu.x,
            y: enu.y,
            timestampMs: fix.timestampMs,
            impliedSpeedMps: verdict.impliedSpeedMps,
        },
        consecutiveRejects: 0,
        dopplerBias:
            doppler != null
                ? updateDopplerBias(
                      state.dopplerBias,
                      verdict.impliedSpeedMps,
                      doppler,
                      dtSec,
                      fix.accuracyM,
                      config
                  )
                : state.dopplerBias,
        rawPosWindow,
        fsm,
        pace: paceStep(
            state.pace,
            deltaDistanceM,
            dtMs,
            fix.timestampMs,
            config.pace
        ),
        elevation: elevationStep(
            state.elevation,
            fix.altitudeM,
            config.elevation.commitThresholdM
        ),
        totalDistanceM: state.totalDistanceM + deltaDistanceM,
        movingTimeMs,
    };

    const snapshot = buildSnapshot(next, fix, deltaDistanceM);
    return {
        state: { ...next, lastSnapshot: snapshot },
        snapshot,
    };
}
