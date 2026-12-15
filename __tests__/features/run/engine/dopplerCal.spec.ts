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
})
