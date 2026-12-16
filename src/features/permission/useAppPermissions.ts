import {
    AuthorizationRequestStatus,
    getRequestStatusForAuthorization,
    isHealthDataAvailable,
    useHealthkitAuthorization,
} from "@kingstinct/react-native-healthkit";
import { useLocationPermissionStore } from "@/src/store/locationPermission";
import * as Location from "expo-location";
import { Barometer, Pedometer } from "expo-sensors";
import {
    getTrackingPermissionsAsync,
    PermissionStatus,
    requestTrackingPermissionsAsync,
} from "expo-tracking-transparency";
import { useCallback } from "react";
import { Alert, Linking, Platform } from "react-native";

import { Labels } from "./alerts";
import type {
    PermissionCheck,
    PermissionGroup,
    PermissionRequestResult,
} from "./types";

// LOCATION (FG)
function rememberLocation(fg: Location.LocationPermissionResponse) {
    useLocationPermissionStore
        .getState()
        .setForegroundGranted(fg.status === "granted");
}

async function checkLocation(): Promise<PermissionCheck> {
    const fg = await Location.getForegroundPermissionsAsync();
    rememberLocation(fg);
    const missing: string[] = [];
    if (fg.status !== "granted") missing.push(Labels.locationFg);
    return { ok: missing.length === 0, missing, details: { fg } };
}

async function requestLocation(): Promise<PermissionRequestResult> {
    let requested = false;
    const missing: string[] = [];
    let fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== "granted") {
        requested = true;
        fg = await Location.requestForegroundPermissionsAsync();
    }
    rememberLocation(fg);
    if (fg.status !== "granted") missing.push(Labels.locationFg);
    return { ok: missing.length === 0, missing, requested, details: { fg } };
}

// SENSORS
async function checkSensors(): Promise<PermissionCheck> {
    const p = await Pedometer.getPermissionsAsync();
    const b = await Barometer.getPermissionsAsync();
    const missing: string[] = [];
    if (p.status !== "granted") missing.push(Labels.activity);
    if (b.status !== "granted") missing.push(Labels.barometer);
    return { ok: missing.length === 0, missing, details: { p, b } };
}

async function requestSensors(): Promise<PermissionRequestResult> {
    let requested = false;
    const missing: string[] = [];

    let p = await Pedometer.getPermissionsAsync();
    if (p.status !== "granted") {
        requested = true;
        p = await Pedometer.requestPermissionsAsync();
    }

    let b = await Barometer.getPermissionsAsync();
    if (b.status !== "granted") {
        requested = true;
        b = await Barometer.requestPermissionsAsync();
    }

    if (p.status !== "granted") missing.push(Labels.activity);
    if (b.status !== "granted") missing.push(Labels.barometer);

    return { ok: missing.length === 0, missing, requested, details: { p, b } };
}

// HEALTHKIT
type HKAuthState = {
    status: AuthorizationRequestStatus;
    request: () => Promise<AuthorizationRequestStatus>;
};

/** 앱이 읽고 쓰는 HealthKit 타입 */
const HEALTHKIT_AUTH = {
    // 경로·거리·걸음·칼로리는 워치가 저장한 운동을 폰 기록으로 옮길 때 읽는다
    toRead: [
        "HKQuantityTypeIdentifierHeartRate",
        "HKWorkoutTypeIdentifier",
        "HKWorkoutRouteTypeIdentifier",
        "HKQuantityTypeIdentifierActiveEnergyBurned",
        "HKQuantityTypeIdentifierDistanceWalkingRunning",
        "HKQuantityTypeIdentifierRunningSpeed",
        "HKQuantityTypeIdentifierStepCount",
    ],
    toWrite: [
        "HKQuantityTypeIdentifierDistanceWalkingRunning",
        "HKQuantityTypeIdentifierActiveEnergyBurned",
        "HKWorkoutTypeIdentifier",
        "HKWorkoutRouteTypeIdentifier",
    ],
} as const;

function useHealthKitBridge(): HKAuthState {
    const [status, request] = useHealthkitAuthorization(HEALTHKIT_AUTH);
    return {
        status: status ?? AuthorizationRequestStatus.unknown,
        request: async () => {
            const next = await request();
            return next ?? AuthorizationRequestStatus.unknown;
        },
    };
}

function checkHealthKit(status: AuthorizationRequestStatus): PermissionCheck {
    const authorized = status === AuthorizationRequestStatus.unnecessary;
    return {
        ok: authorized,
        missing: authorized ? [] : [Labels.healthkit],
        details: { status },
    };
}

/** 지금 HealthKit 권한을 물어야 하는지 네이티브에 확인한다 */
async function readHealthKitStatus(): Promise<AuthorizationRequestStatus> {
    if (Platform.OS !== "ios" || !isHealthDataAvailable()) {
        return AuthorizationRequestStatus.unknown;
    }
    // 훅은 쓰기 목록을 toWrite 로 받지만 원시 API 는 toShare 로 받는다.
    // 그대로 넘기면 쓰기 권한이 빠져, 읽기만 허용된 상태를 "물을 필요 없음"으로 본다.
    return await getRequestStatusForAuthorization({
        toRead: HEALTHKIT_AUTH.toRead,
        toShare: HEALTHKIT_AUTH.toWrite,
    });
}

/** HealthKit 권한을 이미 물었는가. 묻지 않고 확인만 한다(앱을 열 때 창을 띄우지 않으려고). */
export async function hasAskedHealthKit(): Promise<boolean> {
    return (
        (await readHealthKitStatus()) === AuthorizationRequestStatus.unnecessary
    );
}

/**
 * 아직 묻지 않았으면 HealthKit 권한을 묻고, 답할 때까지 기다린다.
 *
 * 훅 상태는 화면이 막 떴을 때 아직 읽히지 않았을 수 있다. 그 값을 믿으면
 * 물어야 할 때 묻지 않으므로, 물을 때마다 네이티브에 확인한다.
 * 건강 권한은 러닝을 시작할 때 처음 묻는다.
 */
async function requestHealthKit(
    hk: HKAuthState
): Promise<PermissionRequestResult> {
    let requested = false;
    let status = await readHealthKitStatus();
    if (status === AuthorizationRequestStatus.shouldRequest) {
        requested = true;
        status = await hk.request();
    }
    const { ok, missing } = checkHealthKit(status);
    return { ok, missing, requested, details: { status } };
}

// ADS/ATT (iOS)
async function checkATT(): Promise<PermissionCheck> {
    if (Platform.OS !== "ios") return { ok: true, missing: [] };
    const att = await getTrackingPermissionsAsync();
    const ok =
        att.status === PermissionStatus.GRANTED ||
        att.status === PermissionStatus.DENIED;
    return {
        ok,
        missing: ok ? [] : [Labels.att ?? "추적 허용(ATT)"],
        details: { att },
    };
}

async function requestATT(): Promise<PermissionRequestResult> {
    const before = await getTrackingPermissionsAsync();

    if (before.status === PermissionStatus.GRANTED) {
        return {
            ok: true,
            missing: [],
            requested: false,
            details: { before, after: before },
        };
    }

    const after = await requestTrackingPermissionsAsync();
    const ok =
        after.status === PermissionStatus.GRANTED ||
        after.status === PermissionStatus.DENIED;

    return {
        ok,
        missing: ok ? [] : ["App Tracking Transparency"],
        requested: true,
        details: { before, after },
    };
}

// PUBLIC HOOK
export function useAppPermissions() {
    const hk = useHealthKitBridge();

    const check = useCallback(
        async (group: PermissionGroup): Promise<PermissionCheck> => {
            switch (group) {
                case "LOCATION":
                    return await checkLocation();
                case "SENSORS":
                    return await checkSensors();
                case "HEALTHKIT":
                    return checkHealthKit(hk.status);
                case "ADS":
                    return await checkATT();
                default:
                    return { ok: true, missing: [] };
            }
        },
        [hk.status]
    );

    const request = useCallback(
        async (group: PermissionGroup): Promise<PermissionRequestResult> => {
            switch (group) {
                case "LOCATION":
                    return await requestLocation();
                case "SENSORS":
                    return await requestSensors();
                case "HEALTHKIT":
                    return await requestHealthKit(hk);
                case "ADS":
                    return await requestATT();
                default:
                    return { ok: true, missing: [], requested: false };
            }
        },
        [hk]
    );

    /** 필수 권한: 실패 시 Alert (예: SENSORS, LOCATION 등) */
    const requestOrAlert = useCallback(
        async (
            group: Extract<PermissionGroup, "SENSORS" | "LOCATION">,
            alertTitle = "권한이 부족해요"
        ): Promise<boolean> => {
            const res = await request(group);
            if (!res.ok && res.missing.length > 0) {
                Alert.alert(alertTitle, "설정에서 권한을 허용해 주세요.", [
                    {
                        text: "설정",
                        style: "default",
                        onPress: () => Linking.openSettings(),
                    },
                ]);
            }
            return res.ok;
        },
        [request]
    );

    /** 선택 권한: Alert 없이 시도 (예: HEALTHKIT, ADS) */
    const requestOptional = useCallback(
        async (
            group: Extract<
                PermissionGroup,
                "HEALTHKIT" | "ADS" | "LOCATION" | "SENSORS"
            >
        ): Promise<PermissionRequestResult> => {
            return await request(group);
        },
        [request]
    );

    return {
        check,
        request,
        requestOrAlert,
        requestOptional,
    };
}
