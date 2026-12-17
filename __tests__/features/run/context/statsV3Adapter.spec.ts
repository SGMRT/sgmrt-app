/**
 * v3 stats 어댑터 — 엔진 누적값 차분 소비 검증
 *
 * 핵심 계약: 엔진은 러닝 상태(일시정지 등)를 모르고 계속 누적하므로,
 * 어댑터가 앵커 차분으로 비러닝 구간(일시정지/코스 대기/완주 대기)의
 * 누적분을 정확히 배제해야 한다.
 */
import { DEFAULT_STATS, updateStats } from "@/src/features/run/context/stats"
import type { EngineSnapshot } from "@/src/features/run/engine/types"
import type { RawRunData } from "@/src/features/run/types"

function engineSnapshot(overrides: Partial<EngineSnapshot>): EngineSnapshot {
  return {
    timestampMs: 0,
    totalDistanceM: 0,
    movingTimeMs: 0,
    deltaDistanceM: 0,
    currentPaceSecPerKm: null,
    motionState: "RUNNING",
    speedMps: 3.3,
    filteredLatitude: 37.5,
    filteredLongitude: 127.0,
    gainM: 0,
    lossM: 0,
    confidence: 0.9,
    ...overrides,
  }
}

function sample(
  timestamp: number,
  engine: Partial<EngineSnapshot>
): RawRunData {
  return {
    timestamp,
    latitude: 37.5,
    longitude: 127.0,
    altitude: 50,
    pressure: null,
    steps: null,
    distance: 0,
    isRunning: null,
    bpm: null,
    engine: engineSnapshot({ timestampMs: timestamp, ...engine }),
    raw: {
      timestamp,
      latitude: 37.5,
      longitude: 127.0,
      accuracy: 5,
      altitude: 50,
      altitudeAccuracy: 5,
      speed: 3.3,
      course: 0,
      pressure: null,
    },
  }
}

describe("v3 stats 어댑터", () => {
  it("엔진 누적값의 차분을 총거리로 누적한다", () => {
    let stats = DEFAULT_STATS
    stats = updateStats(stats, sample(1000, { totalDistanceM: 0 }))
    stats = updateStats(stats, sample(2000, { totalDistanceM: 3.3 }))
    stats = updateStats(stats, sample(3000, { totalDistanceM: 6.6 }))

    expect(stats.totalDistanceM).toBeCloseTo(6.6, 5)
    expect(stats.totalTimeMs).toBe(2000)
  })

  it("첫 샘플은 앵커만 설정한다 (사전 누적분 미가산)", () => {
    // 엔진이 reducer 첫 수용 이전에 이미 5m 누적한 상황 (코스 READY 등)
    let stats = DEFAULT_STATS
    stats = updateStats(stats, sample(1000, { totalDistanceM: 5 }))

    expect(stats.totalDistanceM).toBe(0)

    stats = updateStats(stats, sample(2000, { totalDistanceM: 8 }))
    expect(stats.totalDistanceM).toBeCloseTo(3, 5)
  })

  it("zeroDt(일시정지 재개): 일시정지 중 엔진 누적분을 배제한다", () => {
    let stats = DEFAULT_STATS
    stats = updateStats(stats, sample(1000, { totalDistanceM: 0 }))
    stats = updateStats(stats, sample(2000, { totalDistanceM: 3 }))

    // 일시정지 60초 — 그동안 사용자가 20m 이동 (엔진은 계속 누적)
    // 재개 첫 샘플은 reducer가 zeroDt로 표시
    stats = updateStats(stats, sample(62000, { totalDistanceM: 23 }), {
      zeroDt: true,
    })

    expect(stats.totalDistanceM).toBeCloseTo(3, 5)
    expect(stats.totalTimeMs).toBe(1000) // 일시정지 시간도 미가산

    // 재개 후 이동은 정상 가산
    stats = updateStats(stats, sample(63000, { totalDistanceM: 26.3 }))
    expect(stats.totalDistanceM).toBeCloseTo(6.3, 5)
    expect(stats.totalTimeMs).toBe(2000)
  })

  it("gain/loss도 같은 앵커 방식으로 배제된다 (loss 음수 규약)", () => {
    let stats = DEFAULT_STATS
    stats = updateStats(stats, sample(1000, { gainM: 0, lossM: 0 }))
    stats = updateStats(
      stats,
      sample(2000, { totalDistanceM: 3, gainM: 2, lossM: -1 })
    )
    expect(stats.gainM).toBeCloseTo(2, 5)
    expect(stats.lossM).toBeCloseTo(-1, 5)

    // 일시정지 중 고도 변화(gain +10, loss -5)는 배제
    stats = updateStats(
      stats,
      sample(62000, { totalDistanceM: 3, gainM: 12, lossM: -6 }),
      { zeroDt: true }
    )
    expect(stats.gainM).toBeCloseTo(2, 5)
    expect(stats.lossM).toBeCloseTo(-1, 5)

    stats = updateStats(
      stats,
      sample(63000, { totalDistanceM: 3, gainM: 13, lossM: -6.5 })
    )
    expect(stats.gainM).toBeCloseTo(3, 5)
    expect(stats.lossM).toBeCloseTo(-1.5, 5)
  })

  it("엔진 재시작(누적값 감소) 감지 시 가산 없이 재기준한다", () => {
    let stats = DEFAULT_STATS
    stats = updateStats(stats, sample(1000, { totalDistanceM: 100 }))
    stats = updateStats(stats, sample(2000, { totalDistanceM: 103 }))
    expect(stats.totalDistanceM).toBeCloseTo(3, 5)

    // 태스크 콜드 리스타트 → 엔진 누적 0부터 재시작
    stats = updateStats(stats, sample(3000, { totalDistanceM: 1 }))
    expect(stats.totalDistanceM).toBeCloseTo(3, 5) // 가산 없음

    stats = updateStats(stats, sample(4000, { totalDistanceM: 4.3 }))
    expect(stats.totalDistanceM).toBeCloseTo(6.3, 5)
  })

  it("현재 페이스는 엔진 스냅샷을 sticky로 소비한다", () => {
    let stats = DEFAULT_STATS
    stats = updateStats(
      stats,
      sample(1000, { currentPaceSecPerKm: 300 })
    )
    expect(stats.currentPaceSecPerKm).toBe(300)

    // 엔진 페이스 null(정지) → 이전 값 유지
    stats = updateStats(
      stats,
      sample(2000, { totalDistanceM: 3, currentPaceSecPerKm: null })
    )
    expect(stats.currentPaceSecPerKm).toBe(300)
  })

  it("평균 페이스 = 총거리/경과시간 (저장 정합성)", () => {
    let stats = DEFAULT_STATS
    stats = updateStats(stats, sample(1000, { totalDistanceM: 0 }))
    for (let t = 2; t <= 301; t++) {
      stats = updateStats(
        stats,
        sample(t * 1000, { totalDistanceM: (t - 1) * (1000 / 300) })
      )
    }
    // 300초 동안 1000m → 평균 300초/km
    expect(stats.totalDistanceM).toBeCloseTo(1000, 0)
    expect(stats.avgPaceSecPerKm).toBeCloseTo(300, 0)
  })

  it("engine 메타 없는 샘플은 v2 델타 폴백으로 처리된다", () => {
    let stats = DEFAULT_STATS
    const legacySample: RawRunData = {
      ...sample(1000, {}),
      engine: undefined,
      distance: 2.5,
      movementState: "RUNNING",
    }
    stats = updateStats(stats, legacySample)
    expect(stats.totalDistanceM).toBeCloseTo(2.5, 5)
  })
})
