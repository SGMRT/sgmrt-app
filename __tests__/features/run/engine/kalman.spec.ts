import {
  kfInit,
  kfPosition,
  kfPredict,
  kfSpeed,
  kfUpdateAlongTrackSpeed,
  kfUpdatePosition,
  kfUpdateVelocityVector,
  kfZupt,
} from "@/src/features/run/engine/kalman"
import type { KalmanState } from "@/src/features/run/engine/types"

const Q = 0.5

function expectSymmetricFinite(s: KalmanState) {
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      expect(Number.isFinite(s.P[i * 4 + j])).toBe(true)
      expect(s.P[i * 4 + j]).toBeCloseTo(s.P[j * 4 + i], 6)
    }
    expect(s.P[i * 4 + i]).toBeGreaterThan(0)
  }
}

describe("kalman", () => {
  it("predict 1스텝 손계산 대조 (dt=1, q=0.5)", () => {
    let s = kfInit(0, 0, 10, 4)
    s = kfPredict(s, 1, Q)

    // P'[0][0] = P00 + dt²·P22 + q·dt³/3 = 100 + 16 + 0.1667
    expect(s.P[0]).toBeCloseTo(116.1667, 3)
    // P'[0][2] = dt·P22 + q·dt²/2 = 16 + 0.25
    expect(s.P[2]).toBeCloseTo(16.25, 6)
    // P'[2][2] = P22 + q·dt = 16.5
    expect(s.P[10]).toBeCloseTo(16.5, 6)
    expectSymmetricFinite(s)
  })

  it("위치 업데이트 게인 손계산 대조 (σp=10 사전, σ=5 측정)", () => {
    let s = kfInit(0, 0, 10, 4)
    s = kfUpdatePosition(s, 10, 0, 5)
    // K = 100/(100+25) = 0.8 → px = 8
    expect(s.x[0]).toBeCloseTo(8, 6)
    expect(s.x[1]).toBeCloseTo(0, 6)
    expectSymmetricFinite(s)
  })

  it("무노이즈 정속 위치 관측만으로 속도 수렴 (10스텝, ±5%)", () => {
    const V = 1000 / 300 // 3.333 m/s
    let s = kfInit(0, 0, 10, 4)
    for (let t = 1; t <= 10; t++) {
      s = kfPredict(s, 1, Q)
      s = kfUpdatePosition(s, V * t, 0, 3)
    }
    expect(kfSpeed(s)).toBeGreaterThan(V * 0.95)
    expect(kfSpeed(s)).toBeLessThan(V * 1.05)
    expect(Math.abs(kfPosition(s).x - V * 10)).toBeLessThan(1)
    expectSymmetricFinite(s)
  })

  it("Doppler 속도벡터 융합 시 3스텝 내 수렴", () => {
    const V = 1000 / 300
    let s = kfInit(0, 0, 10, 4)
    for (let t = 1; t <= 3; t++) {
      s = kfPredict(s, 1, Q)
      s = kfUpdatePosition(s, V * t, 0, 3)
      s = kfUpdateVelocityVector(s, V, 0, 0.6)
    }
    expect(kfSpeed(s)).toBeGreaterThan(V * 0.9)
    expect(kfSpeed(s)).toBeLessThan(V * 1.1)
  })

  it("ZUPT 3회로 속도 붕괴 (< 0.1 m/s)", () => {
    const V = 1000 / 300
    let s = kfInit(0, 0, 10, 4, [V, 0])
    for (let t = 1; t <= 3; t++) {
      s = kfPredict(s, 1, Q)
      s = kfZupt(s, 0.05)
    }
    expect(kfSpeed(s)).toBeLessThan(0.1)
    expectSymmetricFinite(s)
  })

  it("along-track 크기 업데이트: 방향 보존, 크기 보정", () => {
    let s = kfInit(0, 0, 5, 1, [3, 0])
    s = kfUpdateAlongTrackSpeed(s, 4, 0.9)
    // 크기는 3→4 방향으로 이동
    expect(kfSpeed(s)).toBeGreaterThan(3)
    expect(kfSpeed(s)).toBeLessThanOrEqual(4)
    // cross-track(vy)은 불변에 가까움
    expect(Math.abs(s.x[3])).toBeLessThan(0.01)
  })

  it("장기 스트레스: 1만 스텝 후에도 P 대칭·유한·양정치 대각", () => {
    // 시드 고정 LCG (결정성)
    let seed = 12345
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed / 0x7fffffff - 0.5
    }
    let s = kfInit(0, 0, 10, 4)
    let trueX = 0
    for (let t = 1; t <= 10000; t++) {
      s = kfPredict(s, 1, Q)
      trueX += 3
      s = kfUpdatePosition(s, trueX + rand() * 8, rand() * 8, 5)
      if (t % 3 === 0) s = kfUpdateVelocityVector(s, 3 + rand(), rand(), 0.6)
      if (t % 7 === 0) s = kfUpdateAlongTrackSpeed(s, 3 + rand(), 0.9)
    }
    expectSymmetricFinite(s)
    expect(kfSpeed(s)).toBeGreaterThan(1)
    expect(kfSpeed(s)).toBeLessThan(6)
  })
})
