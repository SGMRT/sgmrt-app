/**
 * v3 측정 엔진 타입
 *
 * 엔진은 순수·결정론적이다: 모든 시간은 fix timestamp에서 오고,
 * 상태는 입력으로 받아 새 객체로 반환한다 (Date.now()/싱글톤 금지).
 */

import type { EngineConfig } from "./config";

/** 이동 상태 — filters/types의 MovementState와 동일 union (v2 삭제 후 단일화) */
export type MotionState = "STATIONARY" | "WALKING" | "RUNNING";

/** 엔진 입력: 정규화된 GPS 픽스 (iOS의 -1 무효값은 null로 정규화해 전달) */
export interface RawFix {
    timestampMs: number;
    latitude: number;
    longitude: number;
    /** 보고 수평 정확도 (m), 없으면 null */
    accuracyM: number | null;
    /** Doppler 속도 (m/s), 무효(-1)는 null */
    speedMps: number | null;
    /** 진행 방향 (도, 0=북), 무효(-1)는 null */
    courseDeg: number | null;
    /** 블렌딩된 고도 (기압 우선, m), 없으면 null */
    altitudeM: number | null;
    /** 페도미터 구간 스텝: null=데이터 없음, 0=스텝 없음(정지 증거) */
    deltaSteps: number | null;
}

/** 칼만필터 상태: x = [px, py, vx, vy], P는 4x4 row-major */
export interface KalmanState {
    x: [number, number, number, number];
    P: number[];
}

export interface FsmState {
    current: MotionState;
    candidate: MotionState | null;
    candidateStreak: number;
    /** 마지막 양수 스텝 이후 경과 시간 (ms). 스텝 데이터가 없으면 null */
    stepQuietMs: number | null;
}

export interface PaceWindowEntry {
    distanceM: number;
    timeMs: number;
    /** 구간 종료 시각 (ms) */
    timestampMs: number;
}

export interface PaceState {
    window: PaceWindowEntry[];
    /** sticky — 정지 중에도 마지막 값 유지 (제품 정책) */
    lastPaceSecPerKm: number | null;
}

export interface ElevationState {
    lastAltitudeM: number | null;
    /** 커밋 대기 중인 고도 변화량 (m, dead-band) */
    pendingM: number;
    gainM: number;
    /** 음수 누적 (하강) */
    lossM: number;
}

/** 게이트용 마지막 수용 관측 (raw 기준) */
export interface GateAnchor {
    x: number;
    y: number;
    timestampMs: number;
    impliedSpeedMps: number;
}

/** Doppler 배율 보정용 샘플: raw ENU 위치 + 폰 속도값 */
export interface DopplerCalSample {
    x: number;
    y: number;
    timestampMs: number;
    speedMps: number;
    accuracyM?: number | null;
}

export interface DopplerCalState {
    /** 지금 재고 있는 창 (정지·갭·재초기화 때 비운다) */
    window: DopplerCalSample[];
    /** 직선 창에서 잰 (직선거리 / Doppler 적분) 비율, 최근 maxRatios개 */
    ratios: number[];
    /** Doppler에 곱하는 배율 */
    scale: number;
}

export interface EngineState {
    config: EngineConfig;
    /** ENU 로컬 평면 원점 (첫 수용 픽스) */
    anchor: { latitude: number; longitude: number } | null;
    kf: KalmanState | null;
    lastFixTimestampMs: number;
    /** 직전 스텝의 필터 속도 크기 (사다리꼴 적분용) */
    lastFilteredSpeedMps: number;
    gateAnchor: GateAnchor | null;
    consecutiveRejects: number;
    /** spread 계산용 최근 raw 위치 (ENU) */
    rawPosWindow: { x: number; y: number }[];
    fsm: FsmState;
    pace: PaceState;
    elevation: ElevationState;
    dopplerCal: DopplerCalState;
    totalDistanceM: number;
    movingTimeMs: number;
    lastSnapshot: EngineSnapshot | null;
}

/** 엔진 산출 스냅샷 — 총량은 누적값 (델타 아님, 드롭돼도 유실 없음) */
export interface EngineSnapshot {
    timestampMs: number;
    totalDistanceM: number;
    movingTimeMs: number;
    /** 이번 스텝 거리 증분 (RawRunData.distance 하위 호환용) */
    deltaDistanceM: number;
    currentPaceSecPerKm: number | null;
    motionState: MotionState;
    /** 필터 속도 크기 (m/s) */
    speedMps: number;
    /** KF 필터 위치 (참고용 — top-level lat/lng는 raw 유지) */
    filteredLatitude: number;
    filteredLongitude: number;
    gainM: number;
    /** 음수 누적 */
    lossM: number;
    /** accuracy 기반 참고 신뢰도 (0..1) */
    confidence: number;
    /** 갭 직선보간으로 인정된 거리 (디버그) */
    gapBridgedM?: number;
    /** 지금 Doppler에 곱하는 배율 (디버그) */
    dopplerScale?: number;
}

export type RejectReason =
    | "invalid"
    | "duplicate"
    | "accuracy"
    | "jump"
    | "speed"
    | "acceleration";

export interface EngineStepResult {
    state: EngineState;
    /** 거부된 픽스면 null — 직전 스냅샷이 유효값으로 남는다 */
    snapshot: EngineSnapshot | null;
    rejected?: RejectReason;
    reinitialized?: boolean;
}
