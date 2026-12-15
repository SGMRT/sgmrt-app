import type { EngineSnapshot } from "../engine/types";
import type { MovementState } from "../filters/types";

export type RawRunData = {
    timestamp: number;
    latitude: number;
    longitude: number;
    altitude: number | null;
    pressure: number | null;
    steps: {
        totalSteps: number;
        deltaSteps: number;
        last5sSteps: number;
        timestamp: number;
    } | null;
    distance: number;
    isRunning: boolean | null;
    bpm: number | null;
    /** 이동 상태 (v2 파이프라인에서만 사용) */
    movementState?: MovementState;
    /** GPS 신뢰도 0-1 (v2 파이프라인에서만 사용) */
    confidence?: number;
    /**
     * v3 엔진 스냅샷 (v3 파이프라인에서만 존재)
     * 총량은 누적값이므로 다운스트림이 샘플을 드롭해도 유실되지 않는다.
     */
    engine?: EngineSnapshot;
    raw: {
        timestamp: number;
        latitude: number;
        longitude: number;
        accuracy: number | null;
        altitude: number | null;
        altitudeAccuracy: number | null;
        speed: number | null;
        course: number | null;
        pressure: number | null;
    };
};
