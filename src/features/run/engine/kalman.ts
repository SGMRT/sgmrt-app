/**
 * 2D 등속(CV) 칼만필터 — 순수 함수군
 *
 * 상태 x = [px, py, vx, vy] (ENU 미터/초), P는 4x4 row-major 배열.
 * 모든 함수는 입력을 변경하지 않고 새 상태를 반환한다.
 *
 * - 프로세스 노이즈: 연속 백색가속 모델 (스펙트럼 밀도 q)
 * - 업데이트: Joseph form (수치 안정성)
 * - 매 연산 후 대칭화 + 대각 클램프
 */

import type { KalmanState } from "./types";

const N = 4;
const DIAG_MIN = 1e-6;
const DIAG_MAX = 1e6;

// ---------- 행렬 유틸 (4x4 row-major) ----------

function matMul(a: number[], b: number[]): number[] {
    const out = new Array<number>(N * N).fill(0);
    for (let i = 0; i < N; i++) {
        for (let k = 0; k < N; k++) {
            const aik = a[i * N + k];
            if (aik === 0) continue;
            for (let j = 0; j < N; j++) {
                out[i * N + j] += aik * b[k * N + j];
            }
        }
    }
    return out;
}

function matTranspose(a: number[]): number[] {
    const out = new Array<number>(N * N);
    for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
            out[j * N + i] = a[i * N + j];
        }
    }
    return out;
}

function matAdd(a: number[], b: number[]): number[] {
    const out = new Array<number>(N * N);
    for (let i = 0; i < N * N; i++) {
        out[i] = a[i] + b[i];
    }
    return out;
}

function identity(): number[] {
    const out = new Array<number>(N * N).fill(0);
    for (let i = 0; i < N; i++) out[i * N + i] = 1;
    return out;
}

/** 대칭화 + 대각 클램프 (수치 안정성) */
function stabilize(P: number[]): number[] {
    const out = new Array<number>(N * N);
    for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
            out[i * N + j] = (P[i * N + j] + P[j * N + i]) / 2;
        }
    }
    for (let i = 0; i < N; i++) {
        const d = out[i * N + i];
        out[i * N + i] = Math.min(DIAG_MAX, Math.max(DIAG_MIN, d));
    }
    return out;
}

// ---------- 초기화 ----------

export function kfInit(
    px: number,
    py: number,
    posSigmaM: number,
    velSigmaMps: number,
    v0: [number, number] = [0, 0]
): KalmanState {
    const P = new Array<number>(N * N).fill(0);
    P[0 * N + 0] = posSigmaM * posSigmaM;
    P[1 * N + 1] = posSigmaM * posSigmaM;
    P[2 * N + 2] = velSigmaMps * velSigmaMps;
    P[3 * N + 3] = velSigmaMps * velSigmaMps;
    return { x: [px, py, v0[0], v0[1]], P };
}

// ---------- 예측 ----------

/**
 * 등속 모델 예측
 * @param qDensity 가속도 백색잡음 스펙트럼 밀도 (m^2/s^3)
 */
export function kfPredict(
    s: KalmanState,
    dtSec: number,
    qDensity: number
): KalmanState {
    const dt = dtSec;
    const x: KalmanState["x"] = [
        s.x[0] + s.x[2] * dt,
        s.x[1] + s.x[3] * dt,
        s.x[2],
        s.x[3],
    ];

    // F = I + dt * (pos<-vel 결합)
    const F = identity();
    F[0 * N + 2] = dt;
    F[1 * N + 3] = dt;

    // Q: 연속 백색가속 이산화 (축별 [dt^3/3, dt^2/2; dt^2/2, dt])
    const q3 = (qDensity * dt * dt * dt) / 3;
    const q2 = (qDensity * dt * dt) / 2;
    const q1 = qDensity * dt;
    const Q = new Array<number>(N * N).fill(0);
    Q[0 * N + 0] = q3;
    Q[1 * N + 1] = q3;
    Q[0 * N + 2] = q2;
    Q[2 * N + 0] = q2;
    Q[1 * N + 3] = q2;
    Q[3 * N + 1] = q2;
    Q[2 * N + 2] = q1;
    Q[3 * N + 3] = q1;

    const P = stabilize(matAdd(matMul(matMul(F, s.P), matTranspose(F)), Q));
    return { x, P };
}

// ---------- 업데이트 ----------

/**
 * 상태 성분 (i, j) 쌍 측정 업데이트 (독립 노이즈 r)
 * Joseph form: P' = (I-KH)P(I-KH)ᵀ + KRKᵀ
 */
function updatePair(
    s: KalmanState,
    i: number,
    j: number,
    z0: number,
    z1: number,
    r: number
): KalmanState {
    const P = s.P;
    const r2 = r * r;

    // S = H P Hᵀ + R (2x2)
    const s00 = P[i * N + i] + r2;
    const s01 = P[i * N + j];
    const s10 = P[j * N + i];
    const s11 = P[j * N + j] + r2;
    const det = s00 * s11 - s01 * s10;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
        return s;
    }
    const inv00 = s11 / det;
    const inv01 = -s01 / det;
    const inv10 = -s10 / det;
    const inv11 = s00 / det;

    // K = P Hᵀ S⁻¹ (4x2), P Hᵀ = P의 i, j열
    const K = new Array<number>(N * 2);
    for (let row = 0; row < N; row++) {
        const pi = P[row * N + i];
        const pj = P[row * N + j];
        K[row * 2 + 0] = pi * inv00 + pj * inv10;
        K[row * 2 + 1] = pi * inv01 + pj * inv11;
    }

    const y0 = z0 - s.x[i];
    const y1 = z1 - s.x[j];
    const x: KalmanState["x"] = [...s.x];
    for (let row = 0; row < N; row++) {
        x[row] += K[row * 2 + 0] * y0 + K[row * 2 + 1] * y1;
    }

    // I - KH: H가 i, j 성분 선택이므로 KH의 열 i, j에만 K가 들어감
    const IKH = identity();
    for (let row = 0; row < N; row++) {
        IKH[row * N + i] -= K[row * 2 + 0];
        IKH[row * N + j] -= K[row * 2 + 1];
    }

    // Joseph form
    let newP = matMul(matMul(IKH, P), matTranspose(IKH));
    for (let a = 0; a < N; a++) {
        for (let b = 0; b < N; b++) {
            newP[a * N + b] +=
                r2 * (K[a * 2 + 0] * K[b * 2 + 0] + K[a * 2 + 1] * K[b * 2 + 1]);
        }
    }
    newP = stabilize(newP);

    return { x, P: newP };
}

/** 위치 측정 업데이트 (ENU 미터) */
export function kfUpdatePosition(
    s: KalmanState,
    zx: number,
    zy: number,
    sigmaM: number
): KalmanState {
    return updatePair(s, 0, 1, zx, zy, sigmaM);
}

/** 속도벡터 측정 업데이트 (Doppler speed + course) */
export function kfUpdateVelocityVector(
    s: KalmanState,
    vx: number,
    vy: number,
    sigmaMps: number
): KalmanState {
    return updatePair(s, 2, 3, vx, vy, sigmaMps);
}

/**
 * 속도 크기(along-track) 스칼라 업데이트 — course 무효 시 사용
 *
 * 방향은 필터 자신의 v̂에서 빌리고 크기만 관측으로 보정한다 (EKF 선형화
 * h = [0, 0, vx/|v̂|, vy/|v̂|]). cross-track 성분은 건드리지 않는다.
 * 호출 전 |v̂|가 방향 정의 가능 수준인지 caller가 확인할 것.
 */
export function kfUpdateAlongTrackSpeed(
    s: KalmanState,
    speedMps: number,
    sigmaMps: number
): KalmanState {
    const vx = s.x[2];
    const vy = s.x[3];
    const vMag = Math.hypot(vx, vy);
    if (vMag < 1e-6) return s;

    const h2 = vx / vMag;
    const h3 = vy / vMag;
    const P = s.P;
    const r2 = sigmaMps * sigmaMps;

    // Ph (4x1), hᵀPh (스칼라) — h = [0, 0, h2, h3]
    const Ph = new Array<number>(N);
    for (let row = 0; row < N; row++) {
        Ph[row] = P[row * N + 2] * h2 + P[row * N + 3] * h3;
    }
    const S = h2 * (P[2 * N + 2] * h2 + P[2 * N + 3] * h3) +
        h3 * (P[3 * N + 2] * h2 + P[3 * N + 3] * h3) +
        r2;
    if (!Number.isFinite(S) || S < 1e-12) return s;

    const K = Ph.map((v) => v / S);
    const innovation = speedMps - vMag;

    const x: KalmanState["x"] = [...s.x];
    for (let row = 0; row < N; row++) {
        x[row] += K[row] * innovation;
    }

    // Joseph form: (I - K hᵀ) P (I - K hᵀ)ᵀ + r² K Kᵀ
    const IKH = identity();
    for (let row = 0; row < N; row++) {
        IKH[row * N + 2] -= K[row] * h2;
        IKH[row * N + 3] -= K[row] * h3;
    }
    let newP = matMul(matMul(IKH, P), matTranspose(IKH));
    for (let a = 0; a < N; a++) {
        for (let b = 0; b < N; b++) {
            newP[a * N + b] += r2 * K[a] * K[b];
        }
    }
    newP = stabilize(newP);

    return { x, P: newP };
}

/** ZUPT: 정지 확정 시 v=[0,0] 의사측정으로 속도 드리프트 제거 */
export function kfZupt(s: KalmanState, sigmaMps: number): KalmanState {
    return kfUpdateVelocityVector(s, 0, 0, sigmaMps);
}

/**
 * 속도 분산 복원 — 정지(ZUPT) 탈출 시 사용
 *
 * ZUPT가 반복 적용되면 속도 공분산이 붕괴되어, 탈출 후 위치 관측만으로는
 * 속도 재수렴이 매우 느리다. 속도 대각 분산을 복원해 필터가 새 속도를
 * 빠르게 재획득하게 한다 (위치 추정은 유지).
 */
export function kfResetVelocityUncertainty(
    s: KalmanState,
    velSigmaMps: number
): KalmanState {
    const P = [...s.P];
    const v2 = velSigmaMps * velSigmaMps;
    P[2 * N + 2] = Math.max(P[2 * N + 2], v2);
    P[3 * N + 3] = Math.max(P[3 * N + 3], v2);
    return { x: [...s.x], P };
}

/** 필터 속도 크기 (m/s) */
export function kfSpeed(s: KalmanState): number {
    return Math.hypot(s.x[2], s.x[3]);
}

/** 필터 위치 (ENU) */
export function kfPosition(s: KalmanState): { x: number; y: number } {
    return { x: s.x[0], y: s.x[1] };
}
