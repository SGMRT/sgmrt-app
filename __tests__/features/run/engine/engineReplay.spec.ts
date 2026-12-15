/**
 * 엔진 단독 리플레이 — 합성 트레이스를 engineStep에 직접 주입해
 * 거리/페이스 정확도와 배달 주기 불변성을 검증한다.
 * (task/reducer 통합 검증은 replay/ 스펙에서 수행)
 */
import {
  createEngineState,
  engineStep,
} from "@/src/features/run/engine"
import type {
  EngineSnapshot,
  RawFix,
} from "@/src/features/run/engine/types"
import {
  generateJitterTrace,
  generateTrace,
  SyntheticTrace,
} from "../replay/harness"

const PACE_5_00 = 1000 / 300
const PACE_3_30 = 1000 / 210

interface EngineReplayOptions {
  /** 페도미터 데이터 없음 시뮬레이션 */
  noSteps?: boolean
}

function replayEngine(trace: SyntheticTrace, options: EngineReplayOptions = {}) {
  let state = createEngineState()
  const snapshots: EngineSnapshot[] = []
  let lastTs: number | null = null

  for (const loc of trace.locations) {
    const fix: RawFix = {
      timestampMs: loc.timestamp,
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracyM: loc.coords.accuracy,
      speedMps: loc.coords.speed >= 0 ? loc.coords.speed : null,
      courseDeg: loc.coords.heading >= 0 ? loc.coords.heading : null,
      altitudeM: loc.coords.altitude,
      deltaSteps: options.noSteps
        ? null
        : trace.stepsBetween(lastTs ?? loc.timestamp - 1000, loc.timestamp),
    }
    const result = engineStep(state, fix)
    state = result.state
    if (result.snapshot) snapshots.push(result.snapshot)
    lastTs = loc.timestamp
  }

  return { state, snapshots }
}

/** 트레이스 시작 기준 elapsed초 시점(이후 첫) 스냅샷 */
function atSec(
  trace: SyntheticTrace,
  snapshots: EngineSnapshot[],
  sec: number
): EngineSnapshot {
  const t0 = trace.locations[0].timestamp - 1000
  const found = snapshots.find((s) => s.timestampMs >= t0 + sec * 1000)
  if (!found) throw new Error(`no snapshot at ${sec}s`)
  return found
}

describe("엔진 단독 리플레이", () => {
  it("직선 1km 정속(1Hz): 거리 ±2%, 페이스 ±10초/km", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 300, speedMps: PACE_5_00 },
    ])
    const { state } = replayEngine(trace)

    expect(state.totalDistanceM).toBeGreaterThan(980)
    expect(state.totalDistanceM).toBeLessThan(1020)
    expect(state.pace.lastPaceSecPerKm).toBeGreaterThan(290)
    expect(state.pace.lastPaceSecPerKm).toBeLessThan(310)
  })

  it("2Hz 배달: 거리 ±2%", () => {
    const trace = generateTrace(
      [{ type: "run", durationSec: 300, speedMps: PACE_5_00 }],
      { hz: 2 }
    )
    const { state } = replayEngine(trace)

    expect(state.totalDistanceM).toBeGreaterThan(980)
    expect(state.totalDistanceM).toBeLessThan(1020)
  })

  it("지터 배달(0.7/1.3s): 거리 ±2%", () => {
    const trace = generateJitterTrace(
      [{ type: "run", durationSec: 300, speedMps: PACE_5_00 }],
      [700, 1300]
    )
    const { state } = replayEngine(trace)

    expect(state.totalDistanceM).toBeGreaterThan(980)
    expect(state.totalDistanceM).toBeLessThan(1020)
  })

  it("배달 패턴 불변성: 1Hz/2Hz/지터 총거리 상호 편차 ±1%", () => {
    const segments: Parameters<typeof generateTrace>[0] = [
      { type: "run", durationSec: 300, speedMps: PACE_5_00 },
    ]
    const options = { noiseSigmaM: 1.5, noiseRho: 0.95 }

    const results = [
      replayEngine(generateTrace(segments, options)).state.totalDistanceM,
      replayEngine(generateTrace(segments, { ...options, hz: 2 })).state
        .totalDistanceM,
      replayEngine(generateJitterTrace(segments, [700, 1300], options)).state
        .totalDistanceM,
    ]

    const mean = results.reduce((a, b) => a + b, 0) / results.length
    for (const dist of results) {
      expect(Math.abs(dist - mean)).toBeLessThan(mean * 0.01)
    }
  })

  it("신호등 정지(양호 GPS): 정지 60초 유령 거리 5m 미만", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 120, speedMps: PACE_5_00 },
      { type: "stop", durationSec: 60 },
      { type: "run", durationSec: 120, speedMps: PACE_5_00 },
    ])
    const { snapshots, state } = replayEngine(trace)

    const before = atSec(trace, snapshots, 120)
    const after = atSec(trace, snapshots, 180)
    expect(after.totalDistanceM - before.totalDistanceM).toBeLessThan(5)
    expect(state.totalDistanceM).toBeGreaterThan(776)
    expect(state.totalDistanceM).toBeLessThan(824)
  })

  it("저품질 GPS(acc12, σ4) + speed=-1 정지 60초: 유령 거리 10m 미만", () => {
    // Doppler 부재 + 노이즈 위치만으로는 정지 인지에 2~3픽스가 필요해
    // 감속 전환 구간의 잔류 적분이 불가피하다. 10m는 물리적으로 정직한
    // 예산이며 v2 실측(122m) 대비 12배 개선. (양호 GPS는 5m 미만 유지)
    const trace = generateTrace(
      [
        { type: "run", durationSec: 120, speedMps: PACE_5_00 },
        { type: "stop", durationSec: 60 },
        { type: "run", durationSec: 120, speedMps: PACE_5_00 },
      ],
      { noiseSigmaM: 4, noiseRho: 0.9, accuracyM: 12 }
    )
    for (const loc of trace.locations) {
      if (loc.coords.speed === 0) loc.coords.speed = -1
    }
    const { snapshots, state } = replayEngine(trace)

    const before = atSec(trace, snapshots, 120)
    const after = atSec(trace, snapshots, 180)
    expect(after.totalDistanceM - before.totalDistanceM).toBeLessThan(10)
    expect(state.totalDistanceM).toBeGreaterThan(760)
    expect(state.totalDistanceM).toBeLessThan(840)
  })

  it("accuracy 30m 회랑 120초: 거리 비동결, 총거리 ±5%", () => {
    const trace = generateTrace(
      [{ type: "run", durationSec: 240, speedMps: PACE_5_00 }],
      { noiseSigmaM: 3 }
    )
    const t0 = trace.locations[0].timestamp
    for (const loc of trace.locations) {
      const t = (loc.timestamp - t0) / 1000
      if (t >= 60 && t < 180) loc.coords.accuracy = 30
    }
    const { snapshots, state } = replayEngine(trace)

    const start = atSec(trace, snapshots, 60)
    const end = atSec(trace, snapshots, 180)
    const degradedGain = end.totalDistanceM - start.totalDistanceM
    expect(degradedGain).toBeGreaterThan(360)
    expect(degradedGain).toBeLessThan(440)
    expect(state.totalDistanceM).toBeGreaterThan(760)
    expect(state.totalDistanceM).toBeLessThan(840)
  })

  it("터널(30초 유실): 직선 보간 포함 회복, 총거리 ±3%", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 60, speedMps: PACE_5_00 },
      { type: "gap", durationSec: 30, speedMps: PACE_5_00 },
      { type: "run", durationSec: 60, speedMps: PACE_5_00 },
    ])
    const { state } = replayEngine(trace)

    expect(state.totalDistanceM).toBeGreaterThan(485)
    expect(state.totalDistanceM).toBeLessThan(515)
  })

  it("인터벌(5:00→3:30): 전환 15초 내 페이스 수렴, 불가능 페이스 없음", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 90, speedMps: PACE_5_00 },
      { type: "run", durationSec: 90, speedMps: PACE_3_30, cadenceSpm: 190 },
    ])
    const { snapshots } = replayEngine(trace)

    const before = atSec(trace, snapshots, 89)
    expect(before.currentPaceSecPerKm).toBeGreaterThan(285)
    expect(before.currentPaceSecPerKm!).toBeLessThan(315)

    const after15 = atSec(trace, snapshots, 105)
    expect(after15.currentPaceSecPerKm).toBeGreaterThan(195)
    expect(after15.currentPaceSecPerKm!).toBeLessThan(225)

    const impossible = snapshots.filter(
      (s) => s.currentPaceSecPerKm != null && s.currentPaceSecPerKm < 90
    )
    expect(impossible).toHaveLength(0)
  })

  it("Doppler·스텝 모두 없음(시뮬레이터/최악 조건): ZUPT 데드락 없이 거리 ±10%", () => {
    // 회귀: STATIONARY 시작 + ZUPT가 속도를 고정하면 위치가 흘러도
    // 정지 탈출 조건(kfSpeed)이 영원히 불충족되는 데드락이 있었다.
    const trace = generateTrace([
      { type: "run", durationSec: 300, speedMps: PACE_5_00 },
    ])
    for (const loc of trace.locations) {
      loc.coords.speed = -1
      loc.coords.heading = -1
    }
    const { state } = replayEngine(trace, { noSteps: true })

    expect(state.totalDistanceM).toBeGreaterThan(900)
    expect(state.totalDistanceM).toBeLessThan(1100)
  })

  it("저품질 GPS(acc 14.2m) 걷기 + 걸음 데이터 없음: 정지에 갇히지 않고 거리 ≥95% (SA-10)", () => {
    // 회귀: 실기록에서 27분 2km 걷기가 0m로 나왔다. 정지 중 ZUPT가 KF 속도를
    // 0에 묶고, 변위 탈출 임계(0.75×accuracy=10.6m)가 5픽스 걷기 변위(~5m)보다
    // 커서 Doppler 1.3m/s가 계속 와도 정지에서 못 나왔다.
    const trace = generateTrace(
      [
        { type: "run", durationSec: 300, speedMps: 1.3 },
        { type: "stop", durationSec: 30 },
        { type: "run", durationSec: 300, speedMps: 1.3 },
      ],
      { noiseSigmaM: 3, noiseRho: 0.9, accuracyM: 14.2 }
    )
    const { state } = replayEngine(trace, { noSteps: true })

    expect(state.totalDistanceM).toBeGreaterThan(trace.trueDistanceM * 0.95)
    expect(state.totalDistanceM).toBeLessThan(trace.trueDistanceM * 1.05)
  })

  it("초저품질 GPS(acc 28m) 느린 걷기(1.2m/s) + 걸음 데이터 없음: 정지에 갇히지 않고 거리 ±10%", () => {
    const trace = generateTrace(
      [
        { type: "run", durationSec: 300, speedMps: 1.2 },
        { type: "stop", durationSec: 30 },
        { type: "run", durationSec: 300, speedMps: 1.2 },
      ],
      { noiseSigmaM: 4, noiseRho: 0.9, accuracyM: 28 }
    )
    const { state } = replayEngine(trace, { noSteps: true })

    expect(state.totalDistanceM).toBeGreaterThan(trace.trueDistanceM * 0.9)
    expect(state.totalDistanceM).toBeLessThan(trace.trueDistanceM * 1.1)
  })

  it("정지 60초 + 무스텝 확정 + 간헐적 도심 멀티패스 Doppler(1.1m/s): 정지 유령 거리 5m 미만", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 60, speedMps: PACE_5_00 },
      { type: "stop", durationSec: 60 },
      { type: "run", durationSec: 60, speedMps: PACE_5_00 },
    ])
    const t0 = trace.locations[0].timestamp
    for (const loc of trace.locations) {
      const elapsedSec = (loc.timestamp - t0) / 1000
      if (elapsedSec >= 65 && elapsedSec < 115 && Math.floor(elapsedSec) % 3 === 0) {
        loc.coords.speed = 1.1
      }
    }
    const { snapshots } = replayEngine(trace)

    const before = atSec(trace, snapshots, 60)
    const after = atSec(trace, snapshots, 120)
    expect(after.totalDistanceM - before.totalDistanceM).toBeLessThan(5)
  })

  it("폰 속도값이 7% 낮게 읽혀도 직선 구간 긴 기준선으로 보정: 20분 거리 ±2.5% (SA-11)", () => {
    // 실기록 직선 구간에서 폰 속도값은 끝점 직선거리보다 중앙 -3.4%(기기마다 0~-15%)였다.
    // 보정이 없으면 v3는 이 편향을 그대로 물려받아 -7%가 된다.
    // (SA-1에서 지운 1초 간격 좌표 되보정과 달리 지터에 부풀지 않는다: dopplerCal.spec.ts)
    const trace = generateTrace([
      { type: "run", durationSec: 1200, speedMps: PACE_5_00 },
    ])
    for (const loc of trace.locations) {
      if (loc.coords.speed >= 0) loc.coords.speed *= 0.93
    }
    const { state } = replayEngine(trace)

    expect(state.dopplerCal.scale).toBeGreaterThan(1.06)
    expect(state.totalDistanceM).toBeGreaterThan(trace.trueDistanceM * 0.975)
    expect(state.totalDistanceM).toBeLessThan(trace.trueDistanceM * 1.01)
  })

  it("폰 속도값이 정확하면 보정 배율은 1.0 근처에 머문다", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 600, speedMps: PACE_5_00 },
    ])
    const { state } = replayEngine(trace)

    expect(state.dopplerCal.ratios.length).toBeGreaterThan(5)
    expect(state.dopplerCal.scale).toBeGreaterThan(0.98)
    expect(state.dopplerCal.scale).toBeLessThan(1.02)
  })

  it("폰 속도값이 5% 높게 읽히면 아래로 보정: 거리 ±1.5%", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 600, speedMps: PACE_5_00 },
    ])
    for (const loc of trace.locations) {
      if (loc.coords.speed >= 0) loc.coords.speed *= 1.05
    }
    const { state } = replayEngine(trace)

    expect(state.dopplerCal.scale).toBeLessThan(0.97)
    expect(Math.abs(state.totalDistanceM / trace.trueDistanceM - 1)).toBeLessThan(0.015)
  })

  it("스텝 데이터 없이도(GPS 단독) 정지 유령 거리 15m 미만", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 120, speedMps: PACE_5_00 },
      { type: "stop", durationSec: 60 },
      { type: "run", durationSec: 120, speedMps: PACE_5_00 },
    ])
    const { snapshots } = replayEngine(trace, { noSteps: true })

    const before = atSec(trace, snapshots, 120)
    const after = atSec(trace, snapshots, 180)
    expect(after.totalDistanceM - before.totalDistanceM).toBeLessThan(15)
  })

  it("연속 거부 재초기화: 쓰레기 픽스의 고도가 gain/loss에 커밋되지 않는다", () => {
    const t0 = 1_700_000_000_000
    const base = {
      accuracyM: 5,
      speedMps: 1000 / 300,
      courseDeg: 0,
      deltaSteps: 3,
    }
    let state = createEngineState()

    // 정상 북향 주행 (alt 50)
    for (let i = 0; i < 10; i++) {
      const result = engineStep(state, {
        timestampMs: t0 + i * 1000,
        latitude: 37.5 + ((1000 / 300) * i) / 111_320,
        longitude: 127.0,
        altitudeM: 50,
        ...base,
      })
      state = result.state
    }
    const gainBefore = state.elevation.gainM

    // 물리적으로 불가능한 점프 3연속 (고도도 junk +100m) → 3번째에서 재초기화
    for (let i = 10; i < 13; i++) {
      const result = engineStep(state, {
        timestampMs: t0 + i * 1000,
        latitude: 37.6,
        longitude: 127.0,
        altitudeM: 150,
        ...base,
      })
      state = result.state
    }

    // 재초기화 시 고도 체인이 리셋되어 50→150 점프가 커밋되지 않음
    expect(state.elevation.gainM).toBe(gainBefore)

    // 재초기화 이후 같은 고도가 이어져도 불변 (새 기준 150m)
    const after = engineStep(state, {
      timestampMs: t0 + 13_000,
      latitude: 37.6 + 1000 / 300 / 111_320,
      longitude: 127.0,
      altitudeM: 150,
      ...base,
    })
    expect(after.state.elevation.gainM).toBe(gainBefore)
  })

  it("총거리는 단조 비감소 (스냅샷 시계열)", () => {
    const trace = generateTrace([
      { type: "run", durationSec: 60, speedMps: PACE_5_00 },
      { type: "stop", durationSec: 30 },
      { type: "run", durationSec: 60, speedMps: PACE_3_30 },
    ])
    const { snapshots } = replayEngine(trace)

    for (let i = 1; i < snapshots.length; i++) {
      expect(snapshots[i].totalDistanceM).toBeGreaterThanOrEqual(
        snapshots[i - 1].totalDistanceM
      )
    }
  })
})
