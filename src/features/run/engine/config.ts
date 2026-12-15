/**
 * v3 측정 엔진 설정
 *
 * 모든 튜닝 파라미터를 한 곳에 집중한다. 값 변경 시 리플레이 스펙
 * (__tests__/features/run/replay/)으로 회귀를 확인할 것.
 */

export interface KalmanConfig {
    /**
     * 프로세스 노이즈 스펙트럼 밀도 (m^2/s^3, 연속 백색가속 모델)
     * 러닝 가감속 대응 속도와 노이즈 억제의 트레이드오프.
     * 인터벌 페이스 전환 15초 수렴 스펙이 이 값을 핀 고정한다.
     */
    processNoiseDensity: number;
    /** 정지(STATIONARY) 중 프로세스 노이즈 축소 계수 — 공분산 팽창 방지 */
    stationaryProcessFactor: number;
    /**
     * 보고 accuracy → 위치 측정 노이즈 1σ 환산 계수
     * AR(1) 상관 노이즈는 백색 가정을 위반하므로 1.0 이상으로
     * 인플레이션해 위치 과신을 막는다 (속도 추정은 Doppler가 주도).
     */
    accuracyToSigmaScale: number;
    /** 위치 측정 노이즈에 쓰는 accuracy 하한/상한 (m) */
    accuracyFloorM: number;
    accuracyCeilM: number;
    /** Doppler 속도벡터 측정 노이즈 1σ (m/s) — expo-location은 speedAccuracy 미노출 */
    dopplerSigmaMps: number;
    /**
     * 속도벡터(방향 포함) 융합 최소 속도 (m/s) — 저속에서 course 불량.
     * 이 미만의 유효 Doppler(0 포함)는 방향 없이 along-track 크기
     * 업데이트로만 융합된다 (감속/정지 증거).
     */
    dopplerMinSpeedMps: number;
    /** course 무효 시 along-track 크기 업데이트의 노이즈 1σ (m/s) */
    alongTrackSigmaMps: number;
    /** along-track 업데이트에 필요한 최소 추정 속도 (m/s) — 방향 정의 가능 조건 */
    alongTrackMinEstSpeedMps: number;
    /** ZUPT 의사측정 노이즈 1σ (m/s) */
    zuptSigmaMps: number;
    /**
     * 정지 후보(미확정) 단계의 소프트 ZUPT 노이즈 1σ (m/s)
     * 정지 증거가 쌓이는 동안 속도 잔류를 빠르게 죽여 유령 거리를 줄인다.
     */
    candidateZuptSigmaMps: number;
    /**
     * Doppler가 없을 때 걸음 없음이 이어지면 속도≈0 의사측정을 넣는다 (노이즈 1σ, m/s).
     * deltaSteps=0은 "새 걸음 샘플이 0걸음" 또는 "STEP_SILENCE_MS 넘게 샘플 없음"일
     * 때만 온다(location.task). 배달 간격 사이의 빈틈은 null이라 여기 들어오지 않는다.
     */
    pedometerZuptSigmaMps: number;
    /** 위 의사측정을 발동할 무스텝 지속 시간 (ms) */
    pedometerZuptQuietMs: number;
    /** 초기 속도 분산 1σ (m/s) — 러너 속도 사전분포 */
    initVelSigmaMps: number;
    /** 초기 위치 분산 1σ 하한 (m) — max(accuracy, 이 값) */
    initPosSigmaFloorM: number;
}

export interface GateConfig {
    /** 이 값 초과 accuracy는 하드 거부 (m) — 이하는 R 스케일로 자연 저가중 */
    hardAccuracyM: number;
    /** 물리적 최대 속도 (m/s) — 세계기록 수준 */
    maxSpeedMps: number;
    /** 물리적 최대 가속도 (m/s^2) */
    maxAccelMps2: number;
    /** 연속 거부 시 재초기화 임계값 */
    rejectsBeforeReinit: number;
    /** 이 시간 초과 갭은 신호 유실로 보고 재초기화 (초) */
    gapReinitSec: number;
}

export interface MotionConfig {
    /** STATIONARY 진입 속도 상한 (m/s, accuracy 스케일 적용) */
    stationaryEnterSpeedMps: number;
    /** STATIONARY 탈출 속도 하한 (m/s) — 비대칭 히스테리시스 */
    stationaryExitSpeedMps: number;
    /**
     * Doppler 기반 정지 탈출 속도 상한 (m/s).
     * 고 accuracy(20~30m) 환경에서 accuracy 스케일링된 exitSpeed가 너무 커져
     * 느린 걷기가 정지에 고착되는 것을 막는다.
     */
    dopplerExitMaxSpeedMps: number;
    /**
     * 페도미터가 무스텝(stepsQuiet)을 확정한 상태에서
     * 정지 진입(KF 속도) 및 탈출(Doppler 속도) 가드에 쓰는 속도 임계값 (m/s).
     */
    quietStepsSpeedGuardMps: number;
    /**
     * 변위 기반 정지 탈출 하한 (m) — raw 위치 윈도우 양끝 변위가
     * max(이 값, 계수×accuracy)를 넘으면 KF 속도와 무관하게 이동으로 판정.
     * Doppler·스텝이 모두 없을 때 ZUPT가 속도를 0으로 고정해 정지 탈출
     * 조건이 영원히 불충족되는 데드락의 안전핀 (정지 시 변위는 노이즈
     * 수준에 갇히지만 이동 시엔 속도×윈도우초로 커진다).
     */
    stationaryExitDisplacementFloorM: number;
    /** 변위 탈출 임계값의 accuracy 비례 계수 */
    stationaryExitDisplacementAccuracyScale: number;
    /** WALKING → RUNNING 속도 (m/s) */
    runningEnterSpeedMps: number;
    /** RUNNING → WALKING 속도 (m/s) */
    runningExitSpeedMps: number;
    /** 위치 spread 기본 임계값 (m) */
    spreadBaseM: number;
    /** accuracy 비례 spread 계수 — max(spreadBaseM, 계수×accuracy) */
    spreadAccuracyScale: number;
    /** STATIONARY 판정에 필요한 무스텝 지속 시간 (ms) */
    stepQuietMs: number;
    /** STATIONARY 진입 확정 연속 픽스 수 */
    stationaryConfirmStreak: number;
    /**
     * STATIONARY 탈출 확정 연속 픽스 수 — KF 속도 경로에만 적용.
     * 스텝 증거(deltaSteps>0) 경로는 항상 즉시(1픽스) 탈출한다.
     */
    stationaryExitStreak: number;
    /** WALKING↔RUNNING 전이 연속 픽스 수 */
    gaitConfirmStreak: number;
    /** spread 계산 윈도우 크기 (픽스 수) */
    spreadWindowSize: number;
}

export interface EnginePaceConfig {
    /** 페이스 합산 윈도우 (초) */
    windowSec: number;
    /** 최소 유효 페이스 (초/km) — 이보다 빠르면 이상치 */
    minPaceSecPerKm: number;
    /** 이상치 페이스 임계값 (초/km) — 이보다 느리면 윈도우 미반영 */
    outlierPaceThreshold: number;
    /**
     * 페이스 방출 최소 윈도우 누적 시간 (ms)
     * 시작/재개 직후 1샘플 순간값이 '평균'처럼 표시되는 것을 막는다
     * (러닝워치들의 시작 수 초 '--' 표시와 같은 정책).
     * 갭 브리지 엔트리는 자체 시간이 커서 즉시 통과한다.
     */
    minWindowTimeMs: number;
}

/**
 * Doppler 배율 보정 (dopplerCal.ts, SA-11)
 * 직선 창의 끝점 직선거리 / Doppler 적분 비율을 모아 폰 속도값에 곱한다.
 */
export interface DopplerCalConfig {
    enabled: boolean;
    /** 비율을 재는 창 길이 (초) */
    windowSec: number;
    /** 끝점 평균에 쓰는 앞뒤 구간 (초) — 1Hz에서 5픽스 */
    endpointSec: number;
    /** 이보다 짧은 직선거리는 쓰지 않는다 (m) — 끝점 잡음 대비 기준선 확보 */
    minChordM: number;
    /** 5픽스 평활 궤적이 끝점 직선에서 벗어나거나 역주행해도 되는 최대 거리 (m) */
    maxDeviationM: number;
    /** 보정 창에 수용할 최대 accuracyM (m) */
    maxAccuracyM: number;
    /** 이보다 긴 픽스 간격이 생기면 창을 새로 시작한다 (초) */
    maxSampleGapSec: number;
    /** 직선이 아니면 창 앞을 이만큼 버리고 다시 본다 (초) */
    slideSec: number;
    /** 이 범위 밖 비율은 이상치로 버린다 */
    minRatio: number;
    maxRatio: number;
    /** 최근 몇 개 비율의 중앙값을 쓸지 */
    maxRatios: number;
    /** 표본 n개일 때 (중앙값-1)×n/(n+priorWeight)로 1.0 쪽에 당긴다 */
    priorWeight: number;
    /** 최종 배율 범위 */
    minScale: number;
    maxScale: number;
}

export interface EngineConfig {
    kf: KalmanConfig;
    gates: GateConfig;
    motion: MotionConfig;
    dopplerCal: DopplerCalConfig;
    pace: EnginePaceConfig;
    distance: {
        /**
         * 적분 데드존 (m/s) — 이 미만의 필터 속도는 적분하지 않음.
         * 임계값이 거리가 아닌 속도라서 저속 이동의 creep loss가 없다.
         */
        minIntegrationSpeedMps: number;
    };
    elevation: {
        /** 고도 변화 커밋 임계값 (m) — 기압계 노이즈 dead-band */
        commitThresholdM: number;
    };
}

export const ENGINE_CONFIG: EngineConfig = {
    kf: {
        processNoiseDensity: 0.5,
        stationaryProcessFactor: 0.1,
        accuracyToSigmaScale: 1.2,
        accuracyFloorM: 3,
        accuracyCeilM: 30,
        dopplerSigmaMps: 0.6,
        dopplerMinSpeedMps: 0.5,
        alongTrackSigmaMps: 0.9,
        alongTrackMinEstSpeedMps: 0.3,
        zuptSigmaMps: 0.05,
        candidateZuptSigmaMps: 0.3,
        pedometerZuptSigmaMps: 0.8,
        pedometerZuptQuietMs: 1500,
        initVelSigmaMps: 4,
        initPosSigmaFloorM: 10,
    },
    gates: {
        hardAccuracyM: 50,
        maxSpeedMps: 12,
        maxAccelMps2: 5,
        rejectsBeforeReinit: 3,
        gapReinitSec: 10,
    },
    motion: {
        stationaryEnterSpeedMps: 0.3,
        stationaryExitSpeedMps: 0.6,
        dopplerExitMaxSpeedMps: 1.0,
        quietStepsSpeedGuardMps: 1.5,
        stationaryExitDisplacementFloorM: 3.0,
        stationaryExitDisplacementAccuracyScale: 0.75,
        runningEnterSpeedMps: 2.2,
        runningExitSpeedMps: 1.8,
        spreadBaseM: 2.5,
        spreadAccuracyScale: 0.4,
        stepQuietMs: 2000,
        stationaryConfirmStreak: 3,
        stationaryExitStreak: 2,
        gaitConfirmStreak: 3,
        spreadWindowSize: 5,
    },
    // 실기록 직선 구간: Doppler/직선거리 중앙 -3.4%, 기기마다 0~-15%,
    // 같은 기록 안 창별 편차 1σ 약 4.6% (SA-11)
    dopplerCal: {
        enabled: true,
        windowSec: 45,
        endpointSec: 4.5,
        minChordM: 80,
        maxDeviationM: 4,
        maxAccuracyM: 20,
        maxSampleGapSec: 2.5,
        slideSec: 10,
        minRatio: 0.85,
        maxRatio: 1.25,
        maxRatios: 21,
        priorWeight: 0.5,
        minScale: 0.95,
        maxScale: 1.2,
    },
    pace: {
        windowSec: 10,
        minPaceSecPerKm: 90,
        outlierPaceThreshold: 1200,
        minWindowTimeMs: 3000,
    },
    distance: {
        minIntegrationSpeedMps: 0.2,
    },
    elevation: {
        commitThresholdM: 1.0,
    },
};
