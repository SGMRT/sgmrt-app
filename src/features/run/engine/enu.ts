/**
 * 위경도 ↔ 로컬 ENU(East-North) 미터 평면 변환
 *
 * 앵커(원점) 기준 등장방형(equirectangular) 근사. 러닝 반경(<50km)에서
 * 오차는 미터 미만이며, 칼만필터가 요구하는 유클리드 평면을 제공한다.
 */

const EARTH_RADIUS_M = 6371000;
const DEG_TO_RAD = Math.PI / 180;

export interface EnuPoint {
    /** 동쪽(+x) 미터 */
    x: number;
    /** 북쪽(+y) 미터 */
    y: number;
}

export function toEnu(
    anchorLat: number,
    anchorLng: number,
    latitude: number,
    longitude: number
): EnuPoint {
    const cosLat = Math.cos(anchorLat * DEG_TO_RAD);
    return {
        x: (longitude - anchorLng) * DEG_TO_RAD * EARTH_RADIUS_M * cosLat,
        y: (latitude - anchorLat) * DEG_TO_RAD * EARTH_RADIUS_M,
    };
}

export function fromEnu(
    anchorLat: number,
    anchorLng: number,
    point: EnuPoint
): { latitude: number; longitude: number } {
    const cosLat = Math.cos(anchorLat * DEG_TO_RAD);
    return {
        latitude: anchorLat + point.y / EARTH_RADIUS_M / DEG_TO_RAD,
        longitude:
            anchorLng + point.x / (EARTH_RADIUS_M * cosLat) / DEG_TO_RAD,
    };
}
