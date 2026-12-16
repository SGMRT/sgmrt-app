import { queryWorkoutSamples } from "@kingstinct/react-native-healthkit"
import {
  buildWatchRun,
  findWatchWorkouts,
  isImportable,
  pauseIntervals,
  routeToTelemetries,
} from "@/src/features/workoutSync/watchWorkouts"

jest.mock("@kingstinct/react-native-healthkit", () => ({
  queryWorkoutSamples: jest.fn(),
  WorkoutEventType: { pause: 1, resume: 2, motionPaused: 5, motionResumed: 6 },
}))

const T0 = new Date("2026-12-16T00:00:00Z").getTime()
const at = (sec: number) => new Date(T0 + sec * 1000)

/** 10초마다 북쪽으로 30m(3 m/s), 경로 점의 distance 는 직전 점과의 거리(m) */
const loc = (sec: number, i: number, overrides: Record<string, number> = {}) => ({
  date: at(sec),
  latitude: 37.5 + i * 0.00027,
  longitude: 127,
  altitude: 10,
  course: 0,
  horizontalAccuracy: 5,
  verticalAccuracy: 3,
  speed: 3,
  speedAccuracy: 1,
  distance: i === 0 ? undefined : 30,
  ...overrides,
})

const watchSource = {
  sourceRevision: { source: { bundleIdentifier: "com.sgmrt.ghostrunner" } },
  device: { model: "Watch" },
}

function proxy({
  uuid = "w1",
  distanceM = 600,
  locations = Array.from({ length: 21 }, (_, i) => loc(i * 10, i)),
  durationSec = 200,
  events = [] as { type: number; startDate: Date }[],
  source = watchSource,
} = {}) {
  const stats: Record<string, unknown> = {
    HKQuantityTypeIdentifierHeartRate: { averageQuantity: { quantity: 151.4 } },
    HKQuantityTypeIdentifierDistanceWalkingRunning: { sumQuantity: { quantity: distanceM } },
    HKQuantityTypeIdentifierStepCount: { sumQuantity: { quantity: 560 } },
    HKQuantityTypeIdentifierActiveEnergyBurned: { sumQuantity: { quantity: 41.6 } },
  }
  return {
    uuid,
    ...source,
    startDate: at(0),
    endDate: at(durationSec),
    duration: { unit: "s", quantity: durationSec },
    events,
    getStatistic: jest.fn((id: string) => Promise.resolve(stats[id])),
    getWorkoutRoutes: jest.fn(() => Promise.resolve([{ locations }])),
  }
}

describe("pauseIntervals", () => {
  it("직접·자동 일시정지부터 다음 재개까지를 묶는다", () => {
    const out = pauseIntervals(
      [
        { type: 2, startDate: at(60) },
        { type: 1, startDate: at(40) },
        { type: 5, startDate: at(100) },
        { type: 6, startDate: at(110) },
      ],
      at(200)
    )
    expect(out).toEqual([
      { start: at(40).getTime(), end: at(60).getTime() },
      { start: at(100).getTime(), end: at(110).getTime() },
    ])
  })

  it("끝나지 않은 정지는 운동 끝까지로 본다", () => {
    expect(pauseIntervals([{ type: 1, startDate: at(150) }], at(200))).toEqual([
      { start: at(150).getTime(), end: at(200).getTime() },
    ])
  })
})

describe("routeToTelemetries", () => {
  const locations = Array.from({ length: 5 }, (_, i) => loc(i * 10, i))

  it("거리는 m, 속도는 m/s 로 읽어 페이스를 초/km 로 만든다", () => {
    const { telemetries } = routeToTelemetries(locations, {
      pauses: [],
      totalDistanceM: 120,
      bpm: 150,
      cadence: 170,
    })
    expect(telemetries.map((t) => t.dist)).toEqual([0, 30, 60, 90, 120])
    // 3 m/s = 5'33"/km
    expect(telemetries[1].pace).toBeCloseTo(333.3, 1)
    expect(telemetries.every((t) => t.isRunning)).toBe(true)
  })

  it("마지막 누적 거리를 운동 거리에 맞춘다", () => {
    const { telemetries } = routeToTelemetries(locations, {
      pauses: [],
      totalDistanceM: 132,
      bpm: 0,
      cadence: 0,
    })
    expect(telemetries[telemetries.length - 1].dist).toBeCloseTo(132, 2)
  })

  it("일시정지 동안의 점은 멈춘 것으로 두고 시간·거리를 잇는다", () => {
    const { telemetries } = routeToTelemetries(locations, {
      pauses: [{ start: at(15).getTime(), end: at(35).getTime() }],
      totalDistanceM: 60,
      bpm: 0,
      cadence: 0,
    })
    expect(telemetries.map((t) => t.isRunning)).toEqual([true, true, false, false, true])
    expect(telemetries[2].dist).toBe(telemetries[1].dist)
    expect(telemetries[2].timeStamp).toBe(telemetries[1].timeStamp)
    expect(telemetries[4].dist).toBeCloseTo(60, 2)
  })

  it("서 있을 때(느린 속도)는 직전 페이스를 유지한다", () => {
    const slow = [loc(0, 0), loc(10, 1), loc(20, 2, { speed: 0.1 })]
    const { telemetries } = routeToTelemetries(slow, {
      pauses: [],
      totalDistanceM: 60,
      bpm: 0,
      cadence: 0,
    })
    expect(telemetries[2].pace).toBe(telemetries[1].pace)
  })
})

describe("buildWatchRun", () => {
  it("워치 운동을 폰 러닝 저장 형식으로 바꾼다", async () => {
    const run = await buildWatchRun(proxy() as never)

    expect(run).not.toBeNull()
    expect(run?.runTime).toBe(200)
    expect(run?.skipHealthKit).toBe(true)
    expect(run?.userDashboardData).toMatchObject({
      totalDistance: 600,
      averagePace: 333, // 200초 / 0.6km
      averageCadence: 168, // 560걸음 / 200초
      bpm: 151,
      totalCalories: 42,
    })
    expect(run?.telemetries).toHaveLength(21)
    expect(run?.rawData[0]).toMatchObject({ latitude: 37.5, longitude: 127 })
  })

  it("단위를 지역 설정에 맡기지 않고 직접 정해 묻는다", async () => {
    const p = proxy()
    await buildWatchRun(p as never)
    expect(p.getStatistic).toHaveBeenCalledWith("HKQuantityTypeIdentifierDistanceWalkingRunning", "m")
    expect(p.getStatistic).toHaveBeenCalledWith("HKQuantityTypeIdentifierHeartRate", "count/min")
  })

  it("500m 보다 짧거나 경로가 없으면 옮기지 않는다", async () => {
    expect(await buildWatchRun(proxy({ distanceM: 499 }) as never)).toBeNull()
    expect(await buildWatchRun(proxy({ locations: [] }) as never)).toBeNull()
  })

  it("걸음 권한이 없어도 나머지로 만든다", async () => {
    const p = proxy()
    p.getStatistic.mockImplementation((id: string) =>
      id === "HKQuantityTypeIdentifierStepCount"
        ? Promise.reject(new Error("denied"))
        : Promise.resolve({ sumQuantity: { quantity: 600 }, averageQuantity: { quantity: 150 } })
    )
    const run = await buildWatchRun(p as never)
    expect(run?.userDashboardData.averageCadence).toBe(0)
  })
})

describe("findWatchWorkouts / isImportable", () => {
  it("고스트러너 워치가 저장했고 아직 안 옮긴, 기준 이후 운동만 고른다", async () => {
    ;(queryWorkoutSamples as jest.Mock).mockResolvedValue([
      proxy({ uuid: "ok" }),
      proxy({ uuid: "done" }),
      proxy({ uuid: "phone", source: { ...watchSource, device: { model: "iPhone" } } }),
      proxy({
        uuid: "other-app",
        source: { ...watchSource, sourceRevision: { source: { bundleIdentifier: "com.apple.health" } } },
      }),
    ])

    const found = await findWatchWorkouts({ excludeIds: ["done"] })
    expect(found.map((p) => p.uuid)).toEqual(["ok"])

    const none = await findWatchWorkouts({ excludeIds: [], since: at(1) })
    expect(none).toHaveLength(0)
  })

  it("개수를 셀 때는 거리와 경로만 본다", async () => {
    expect(await isImportable(proxy() as never)).toBe(true)
    expect(await isImportable(proxy({ distanceM: 100 }) as never)).toBe(false)
  })
})
