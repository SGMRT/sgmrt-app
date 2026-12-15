import { ENGINE_CONFIG } from "@/src/features/run/engine/config"
import {
  createDopplerCalState,
  dopplerCalStep,
  dopplerScaleOf,
  windowRatio,
} from "@/src/features/run/engine/dopplerCal"
import type { DopplerCalSample } from "@/src/features/run/engine/types"
import { gaussianFactory, mulberry32 } from "../replay/harness"

const CAL = ENGINE_CONFIG.dopplerCal

interface PathOptions {
  speedMps?: number
  seconds?: number
  /** 폰 속도값 배율 (0.95 = 5% 낮게 읽음) */
  dopplerBias?: number
  /** 픽스마다 독립인 위치 지터 1σ (m) */
  jitterM?: number
  /** 지정하면 이 반지름의 원호를 따라 돈다 */
  turnRadiusM?: number
  seed?: number
  startMs?: number
}

function path(options: PathOptions = {}): DopplerCalSample[] {
  const {
    speedMps = 3,
    seconds = CAL.windowSec,
    dopplerBias = 1,
    jitterM = 0,
    turnRadiusM,
    seed = 1,
    startMs = 1_700_000_000_000,
  } = options
  const gaussian = gaussianFactory(mulberry32(seed))
  const samples: DopplerCalSample[] = []
  for (let t = 0; t <= seconds; t++) {
    const s = speedMps * t
    let x = s
    let y = 0
    if (turnRadiusM) {
      const angle = s / turnRadiusM
      x = turnRadiusM * Math.sin(angle)
      y = turnRadiusM * (1 - Math.cos(angle))
    }
    samples.push({
      x: x + jitterM * gaussian(),
      y: y + jitterM * gaussian(),
      timestampMs: startMs + t * 1000,
      speedMps: speedMps * dopplerBias,
    })
  }
  return samples
}

describe("dopplerCal", () => {
  it("직선 창: 폰 속도값이 5% 낮으면 비율 ≈ 1/0.95", () => {
    const ratio = windowRatio(path({ dopplerBias: 0.95 }), CAL)
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeGreaterThan((1 / 0.95) * 0.995)
    expect(ratio!).toBeLessThan((1 / 0.95) * 1.005)
  })

  it("위치 지터(1.5m)가 있어도 비율이 위로 부풀지 않는다 (1초 간격 좌표 되보정과의 차이)", () => {
    // SA-1에서 지운 되보정은 이 조건에서 +13~14%였다. 끝점 평균 + 긴 기준선이라 지터가 쌓이지 않는다
    const ratios: number[] = []
    for (let seed = 1; seed <= 40; seed++) {
      const r = windowRatio(path({ jitterM: 1.5, seed }), CAL)
      if (r != null) ratios.push(r)
    }
    expect(ratios.length).toBeGreaterThan(30)
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length
    expect(mean).toBeGreaterThan(0.99)
    expect(mean).toBeLessThan(1.01)
  })

  it("곡선(반지름 60m)은 직선 창이 아니라 비율을 재지 않는다", () => {
    expect(windowRatio(path({ turnRadiusM: 60 }), CAL)).toBeNull()
  })

  it("기준선이 짧으면(1m/s, 45m) 비율을 재지 않는다", () => {
    expect(windowRatio(path({ speedMps: 1 }), CAL)).toBeNull()
  })

  it("배율: 표본이 적으면 1.0 쪽으로 당기고 범위를 넘지 않는다", () => {
    expect(dopplerScaleOf([], CAL)).toBe(1)
    const one = dopplerScaleOf([1.06], CAL)
    expect(one).toBeGreaterThan(1)
    expect(one).toBeLessThan(1.06)
    expect(dopplerScaleOf(Array(15).fill(1.06), CAL)).toBeGreaterThan(1.055)
    expect(dopplerScaleOf(Array(21).fill(1.06), CAL)).toBeGreaterThan(1.055)
    expect(dopplerScaleOf(Array(15).fill(1.24), CAL)).toBe(CAL.maxScale)
    expect(dopplerScaleOf(Array(15).fill(0.86), CAL)).toBe(CAL.minScale)
  })

  it("창이 차면 비율을 모으고 창을 새로 시작한다", () => {
    let state = createDopplerCalState()
    for (const sample of path({ dopplerBias: 0.95 })) {
      state = dopplerCalStep(state, sample, CAL)
    }
    expect(state.ratios).toHaveLength(1)
    expect(state.window).toHaveLength(1)
    expect(state.scale).toBeGreaterThan(1.01)
  })

  it("Doppler 없음·정지(null)와 픽스 간격 갭은 창만 비우고 배율은 유지한다", () => {
    let state = createDopplerCalState()
    for (const sample of path({ dopplerBias: 0.95 })) {
      state = dopplerCalStep(state, sample, CAL)
    }
    const learned = state.scale

    const half = path({ seconds: 20, startMs: 1_800_000_000_000 })
    for (const sample of half) state = dopplerCalStep(state, sample, CAL)
    expect(state.window.length).toBe(half.length)

    state = dopplerCalStep(state, null, CAL)
    expect(state.window).toHaveLength(0)
    expect(state.scale).toBe(learned)

    for (const sample of half) state = dopplerCalStep(state, sample, CAL)
    const late = { ...half[half.length - 1], timestampMs: half[half.length - 1].timestampMs + 5000 }
    state = dopplerCalStep(state, late, CAL)
    expect(state.window).toHaveLength(1)
    expect(state.scale).toBe(learned)
  })

  it("직선 내 반환점/되돌아오기(110m 전진 후 7m 후퇴)는 비율을 재지 않는다", () => {
    const startMs = 1_700_000_000_000
    const samples: DopplerCalSample[] = []
    let x = 0
    for (let t = 0; t <= CAL.windowSec; t++) {
      if (t <= 36) x = 3.05 * t // ~109.8m 전진
      else x -= 1.0 // 9초 동안 ~9m 후퇴 (5픽스 이동평균에서도 >4m 역주행)
      samples.push({
        x,
        y: 0,
        timestampMs: startMs + t * 1000,
        speedMps: 3.0,
      })
    }
    expect(windowRatio(samples, CAL)).toBeNull()
  })

  it("고속 직선 주행(5.5 m/s)은 along-track 단조성 체크를 정상 통과한다", () => {
    const ratio = windowRatio(path({ speedMps: 5.5, dopplerBias: 0.95 }), CAL)
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeGreaterThan((1 / 0.95) * 0.995)
    expect(ratio!).toBeLessThan((1 / 0.95) * 1.005)
  })

  it("1Hz 미세 타임스탬프 지터(1005ms 간격)에서도 5픽스 평균 및 정확한 비율 계산", () => {
    const startMs = 1_700_000_000_000
    const speedMps = 3.0
    const dopplerBias = 0.95
    const samples: DopplerCalSample[] = []
    for (let i = 0; i <= 45; i++) {
      const tSec = i * 1.005
      samples.push({
        x: speedMps * tSec,
        y: 0,
        timestampMs: startMs + Math.round(tSec * 1000),
        speedMps: speedMps * dopplerBias,
      })
    }
    const ratio = windowRatio(samples, CAL)
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeGreaterThan((1 / 0.95) * 0.995)
    expect(ratio!).toBeLessThan((1 / 0.95) * 1.005)
  })

  it("창 내부 2.0초 단발 갭은 허용하고 정확한 비율을 계산한다", () => {
    const startMs = 1_700_000_000_000
    const speedMps = 3.0
    const dopplerBias = 0.95
    let state = createDopplerCalState()
    for (let t = 0; t <= CAL.windowSec; t++) {
      if (t === 22) continue // 2.0초 간격 생성
      state = dopplerCalStep(
        state,
        {
          x: speedMps * t,
          y: 0,
          timestampMs: startMs + t * 1000,
          speedMps: speedMps * dopplerBias,
        },
        CAL
      )
    }
    expect(state.ratios).toHaveLength(1)
    expect(state.ratios[0]).toBeGreaterThan((1 / 0.95) * 0.995)
    expect(state.ratios[0]).toBeLessThan((1 / 0.95) * 1.005)
  })

  it("accuracyM 게이트: 30m는 창을 비우고 배율은 유지, 14.2m는 정상 학습", () => {
    let state = createDopplerCalState()
    for (const sample of path({ dopplerBias: 0.95 })) {
      state = dopplerCalStep(state, { ...sample, accuracyM: 14.2 }, CAL)
    }
    expect(state.ratios).toHaveLength(1)
    const learned = state.scale

    const half = path({ seconds: 20, startMs: 1_800_000_000_000 })
    for (const sample of half) {
      state = dopplerCalStep(state, { ...sample, accuracyM: 14.2 }, CAL)
    }
    expect(state.window.length).toBe(half.length)

    const badSample = {
      ...half[half.length - 1],
      timestampMs: half[half.length - 1].timestampMs + 1000,
      accuracyM: 30,
    }
    state = dopplerCalStep(state, badSample, CAL)
    expect(state.window).toHaveLength(0)
    expect(state.scale).toBe(learned)
  })

  it("AR(1) 상관 GPS 드리프트(rho=0.92, sigma=3m)에서도 위로 편향되지 않고 1창 수축이 안정적이다", () => {
    const ratios: number[] = []
    const phi = 0.92
    const innovSigma = 3 * Math.sqrt(1 - phi * phi)
    for (let seed = 1; seed <= 40; seed++) {
      const gaussian = gaussianFactory(mulberry32(seed))
      let ex = 0
      let ey = 0
      const samples: DopplerCalSample[] = []
      for (let t = 0; t <= CAL.windowSec; t++) {
        ex = phi * ex + innovSigma * gaussian()
        ey = phi * ey + innovSigma * gaussian()
        samples.push({
          x: 3 * t + ex,
          y: ey,
          timestampMs: 1_700_000_000_000 + t * 1000,
          speedMps: 3,
        })
      }
      const r = windowRatio(samples, CAL)
      if (r != null) ratios.push(r)
    }
    expect(ratios.length).toBeGreaterThan(20)
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length
    expect(mean).toBeGreaterThan(0.985)
    expect(mean).toBeLessThan(1.015)

    // 단일 창 수축으로 극단값이 그대로 들어가지 않는지 확인
    const singleScales = ratios.map((r) => dopplerScaleOf([r], CAL))
    const maxShift = Math.max(...singleScales.map((s) => Math.abs(s - 1)))
    const maxRawShift = Math.max(...ratios.map((r) => Math.abs(r - 1)))
    expect(maxShift).toBeLessThan(maxRawShift * 0.75)
  })
})
