import { fromEnu, toEnu } from "@/src/features/run/engine/enu"
import { haversineMeters } from "@/src/features/run/utils/haversineMeters"

const ANCHOR_LAT = 37.5
const ANCHOR_LNG = 127.0

describe("enu", () => {
  it("왕복 변환 오차 < 1cm (1km 반경)", () => {
    const points = [
      { latitude: 37.509, longitude: 127.0 },
      { latitude: 37.5, longitude: 127.0113 },
      { latitude: 37.4955, longitude: 126.9931 },
    ]
    for (const p of points) {
      const enu = toEnu(ANCHOR_LAT, ANCHOR_LNG, p.latitude, p.longitude)
      const back = fromEnu(ANCHOR_LAT, ANCHOR_LNG, enu)
      const errM = haversineMeters(
        p.latitude,
        p.longitude,
        back.latitude,
        back.longitude
      )
      expect(errM).toBeLessThan(0.01)
    }
  })

  it("ENU 평면 거리는 haversine과 0.1% 이내 일치 (1km)", () => {
    const p1 = { latitude: 37.5001, longitude: 127.0002 }
    const p2 = { latitude: 37.5072, longitude: 127.0065 }
    const e1 = toEnu(ANCHOR_LAT, ANCHOR_LNG, p1.latitude, p1.longitude)
    const e2 = toEnu(ANCHOR_LAT, ANCHOR_LNG, p2.latitude, p2.longitude)
    const enuDist = Math.hypot(e2.x - e1.x, e2.y - e1.y)
    const havDist = haversineMeters(
      p1.latitude,
      p1.longitude,
      p2.latitude,
      p2.longitude
    )
    expect(Math.abs(enuDist - havDist) / havDist).toBeLessThan(0.001)
  })

  it("축 방향 부호: 북쪽 이동 = +y, 동쪽 이동 = +x", () => {
    const north = toEnu(ANCHOR_LAT, ANCHOR_LNG, 37.501, 127.0)
    expect(north.y).toBeGreaterThan(0)
    expect(Math.abs(north.x)).toBeLessThan(0.001)

    const east = toEnu(ANCHOR_LAT, ANCHOR_LNG, 37.5, 127.001)
    expect(east.x).toBeGreaterThan(0)
    expect(Math.abs(east.y)).toBeLessThan(0.001)
  })
})
