import { ENGINE_CONFIG } from "@/src/features/run/engine/config"
import {
  createFsmState,
  fsmStep,
  FsmInput,
} from "@/src/features/run/engine/motionFsm"
import type { FsmState } from "@/src/features/run/engine/types"

const MOTION = ENGINE_CONFIG.motion

function step(state: FsmState, overrides: Partial<FsmInput>): FsmState {
  return fsmStep(
    state,
    {
      kfSpeedMps: 0,
      dopplerSpeedMps: null,
      spreadM: 0,
      windowDisplacementM: 0,
      accuracyM: 5,
      deltaSteps: null,
      dtMs: 1000,
      ...overrides,
    },
    MOTION
  )
}

describe("motionFsm", () => {
  it("초기 상태는 STATIONARY", () => {
    expect(createFsmState().current).toBe("STATIONARY")
  })

  it("STATIONARY → WALKING: 스텝 증거는 즉시 탈출 (출발 감지)", () => {
    let s = createFsmState()
    s = step(s, { deltaSteps: 2, kfSpeedMps: 0.2 })
    expect(s.current).toBe("WALKING")
  })

  it("STATIONARY → WALKING: KF 속도 초과 2연속", () => {
    let s = createFsmState()
    s = step(s, { kfSpeedMps: 1.0 })
    expect(s.current).toBe("STATIONARY")
    s = step(s, { kfSpeedMps: 1.2 })
    expect(s.current).toBe("WALKING")
  })

  it("STATIONARY → WALKING: Doppler 2연속 (ZUPT로 KF 속도가 묶여도, SA-10)", () => {
    // 실기록: accuracy 14.2m 고정 + 1.3m/s 걷기 + 걸음 데이터 없음에서
    // KF 속도 0.01, 5픽스 변위 5m(임계 10.6m)라 예전에는 정지에서 못 나왔다
    let s = createFsmState()
    const walking = {
      kfSpeedMps: 0.01,
      dopplerSpeedMps: 1.3,
      windowDisplacementM: 5,
      spreadM: 2,
      accuracyM: 14.2,
      deltaSteps: null,
    }
    s = step(s, walking)
    expect(s.current).toBe("STATIONARY")
    s = step(s, walking)
    expect(s.current).toBe("WALKING")
  })

  it("정지 중 Doppler 잡음(임계 미만)은 탈출 증거가 아니다", () => {
    // accuracy 14.2m → 탈출 임계 0.6 × 1.42 = 0.85m/s
    let s = createFsmState()
    for (let i = 0; i < 10; i++) {
      s = step(s, {
        kfSpeedMps: 0.01,
        dopplerSpeedMps: 0.7,
        windowDisplacementM: 3,
        accuracyM: 14.2,
      })
    }
    expect(s.current).toBe("STATIONARY")
  })

  it("고 accuracy(28m) + 느린 걷기(1.2m/s) + 걸음 없음(null): Doppler 상한 캡으로 WALKING 탈출", () => {
    let s = createFsmState()
    const slowWalking = {
      kfSpeedMps: 0.01,
      dopplerSpeedMps: 1.2,
      windowDisplacementM: 4,
      spreadM: 2,
      accuracyM: 28,
      deltaSteps: null,
    }
    s = step(s, slowWalking)
    expect(s.current).toBe("STATIONARY")
    s = step(s, slowWalking)
    expect(s.current).toBe("WALKING")
  })

  it("정지 + 무스텝 확정(stepQuietMs=3000, deltaSteps=0) + 도심 멀티패스 Doppler(1.1m/s): STATIONARY 유지", () => {
    let s: FsmState = {
      current: "STATIONARY",
      candidate: null,
      candidateStreak: 0,
      stepQuietMs: 3000,
    }
    for (let i = 0; i < 5; i++) {
      s = step(s, {
        kfSpeedMps: 0.01,
        dopplerSpeedMps: 1.1,
        windowDisplacementM: 2,
        spreadM: 2,
        accuracyM: 10,
        deltaSteps: 0,
      })
    }
    expect(s.current).toBe("STATIONARY")
  })

  it("정지 + 무스텝 확정 + 고속 무스텝 이동(Doppler 2.0m/s) 2연속: WALKING 탈출", () => {
    let s: FsmState = {
      current: "STATIONARY",
      candidate: null,
      candidateStreak: 0,
      stepQuietMs: 3000,
    }
    const fast = {
      kfSpeedMps: 0.01,
      dopplerSpeedMps: 2.0,
      windowDisplacementM: 4,
      spreadM: 2,
      accuracyM: 10,
      deltaSteps: 0,
    }
    s = step(s, fast)
    expect(s.current).toBe("STATIONARY")
    s = step(s, fast)
    expect(s.current).toBe("WALKING")
  })

  it("WALKING → RUNNING: 2.2m/s 초과 3연속 (히스테리시스)", () => {
    let s: FsmState = {
      current: "WALKING",
      candidate: null,
      candidateStreak: 0,
      stepQuietMs: 0,
    }
    s = step(s, { kfSpeedMps: 2.5, deltaSteps: 3 })
    s = step(s, { kfSpeedMps: 2.5, deltaSteps: 3 })
    expect(s.current).toBe("WALKING")
    s = step(s, { kfSpeedMps: 2.5, deltaSteps: 3 })
    expect(s.current).toBe("RUNNING")
  })

  it("RUNNING은 1.8m/s 미만으로 떨어져야 WALKING (밴드 내 유지)", () => {
    let s: FsmState = {
      current: "RUNNING",
      candidate: null,
      candidateStreak: 0,
      stepQuietMs: 0,
    }
    for (let i = 0; i < 5; i++) {
      s = step(s, { kfSpeedMps: 2.0, deltaSteps: 3 })
    }
    expect(s.current).toBe("RUNNING")
    for (let i = 0; i < 3; i++) {
      s = step(s, { kfSpeedMps: 1.5, deltaSteps: 2 })
    }
    expect(s.current).toBe("WALKING")
  })

  it("정지 진입: 스텝 3초 무증거 + 저스프레드 + Doppler 정적 → 3연속 확정", () => {
    let s: FsmState = {
      current: "RUNNING",
      candidate: null,
      candidateStreak: 0,
      stepQuietMs: 0,
    }
    // 스텝 0이 이어지며 quiet 시간이 쌓임 (3초 도달 전엔 후보 없음)
    s = step(s, { kfSpeedMps: 1.2, deltaSteps: 0, dopplerSpeedMps: 0 })
    s = step(s, { kfSpeedMps: 1.0, deltaSteps: 0, dopplerSpeedMps: 0 })
    s = step(s, { kfSpeedMps: 0.9, deltaSteps: 0, dopplerSpeedMps: 0 })
    expect(s.current).toBe("RUNNING")
    // quiet >= 3000ms 이후 3연속 확정
    s = step(s, { kfSpeedMps: 0.8, deltaSteps: 0, dopplerSpeedMps: 0 })
    s = step(s, { kfSpeedMps: 0.7, deltaSteps: 0, dopplerSpeedMps: 0 })
    s = step(s, { kfSpeedMps: 0.6, deltaSteps: 0, dopplerSpeedMps: 0 })
    expect(s.current).toBe("STATIONARY")
  })

  it("스텝 데이터 없음(null)은 0과 다르다: KF 속도 낮아야만 정지 후보", () => {
    let s: FsmState = {
      current: "WALKING",
      candidate: null,
      candidateStreak: 0,
      stepQuietMs: null,
    }
    // null 스텝 + 속도 1.0 → 정지 증거 아님 (스텝 폴백은 enterSpeed 미만 요구)
    for (let i = 0; i < 5; i++) {
      s = step(s, { kfSpeedMps: 1.0, deltaSteps: null })
    }
    expect(s.current).toBe("WALKING")
    // null 스텝 + 속도 0.1 → 정지 진입
    for (let i = 0; i < 3; i++) {
      s = step(s, { kfSpeedMps: 0.1, deltaSteps: null })
    }
    expect(s.current).toBe("STATIONARY")
  })

  it("저품질 accuracy는 spread 임계값을 올려 정지 진입을 유지한다", () => {
    let s: FsmState = {
      current: "WALKING",
      candidate: null,
      candidateStreak: 0,
      stepQuietMs: 4000,
    }
    // accuracy 12m → spread 허용 max(2.5, 0.4×12)=4.8m
    for (let i = 0; i < 3; i++) {
      s = step(s, {
        kfSpeedMps: 0.5,
        deltaSteps: 0,
        spreadM: 4.0,
        accuracyM: 12,
      })
    }
    expect(s.current).toBe("STATIONARY")
  })

  it("이동 재개 중 스퓨리어스 정지 후보는 스텝 재개로 무효화", () => {
    let s: FsmState = {
      current: "RUNNING",
      candidate: "STATIONARY",
      candidateStreak: 2,
      stepQuietMs: 5000,
    }
    s = step(s, { kfSpeedMps: 2.5, deltaSteps: 3 })
    expect(s.current).toBe("RUNNING")
    expect(s.candidate).toBeNull()
    expect(s.stepQuietMs).toBe(0)
  })
})
