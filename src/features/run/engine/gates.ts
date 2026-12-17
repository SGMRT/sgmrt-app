/**
 * KF 이전 물리 게이트
 *
 * 명백히 물리적으로 불가능한 픽스를 필터에 넣기 전에 거른다.
 * 시간 인지: 임계값은 경과 시간에 비례하므로 신호 유실 후의
 * 정상 이동을 거부하지 않는다 (v2 OutlierDetector 정책 계승).
 *
 * - accuracy 거부는 재초기화 카운터에 넣지 않는다 (나쁜 픽스가 앵커가 되면 안됨)
 * - dt<=0 중복/역전은 조용히 드롭 (카운터 미포함)
 */

import type { GateConfig } from "./config";
import type { GateAnchor, RejectReason } from "./types";

export type GateVerdict =
    | { action: "accept"; impliedSpeedMps: number; dtSec: number }
    | { action: "reject"; reason: RejectReason; countsTowardReinit: boolean };

export function evaluateGate(
    anchor: GateAnchor | null,
    enuX: number,
    enuY: number,
    timestampMs: number,
    accuracyM: number | null,
    config: GateConfig
): GateVerdict {
    if (
        !Number.isFinite(enuX) ||
        !Number.isFinite(enuY) ||
        !Number.isFinite(timestampMs)
    ) {
        return { action: "reject", reason: "invalid", countsTowardReinit: false };
    }

    if (accuracyM != null && accuracyM > config.hardAccuracyM) {
        return {
            action: "reject",
            reason: "accuracy",
            countsTowardReinit: false,
        };
    }

    if (anchor === null) {
        return { action: "accept", impliedSpeedMps: 0, dtSec: 0 };
    }

    const dtSec = (timestampMs - anchor.timestampMs) / 1000;
    if (dtSec <= 0) {
        return {
            action: "reject",
            reason: "duplicate",
            countsTowardReinit: false,
        };
    }

    const dist = Math.hypot(enuX - anchor.x, enuY - anchor.y);
    const impliedSpeedMps = dist / dtSec;

    if (impliedSpeedMps > config.maxSpeedMps) {
        return { action: "reject", reason: "speed", countsTowardReinit: true };
    }

    const accel = Math.abs(impliedSpeedMps - anchor.impliedSpeedMps) / dtSec;
    if (accel > config.maxAccelMps2) {
        return {
            action: "reject",
            reason: "acceleration",
            countsTowardReinit: true,
        };
    }

    return { action: "accept", impliedSpeedMps, dtSec };
}
