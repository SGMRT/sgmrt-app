import expoLiveActivity from "@/modules/expo-live-activity";
import { devLog, errorLog } from "@/src/utils/devLog";
import { trackAmplitude } from "@/src/utils/trackAmplitude";
import * as amplitude from "@amplitude/analytics-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAudioModeAsync } from "expo-audio";
import Constants from "expo-constants";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import {
    getTrackingPermissionsAsync,
    PermissionStatus,
} from "expo-tracking-transparency";
import { useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { runAfterInteractions } from "@/src/utils/runAfterInteractions";
import { Settings } from "react-native-fbsdk-next";
import {
    refreshAdsConsentInfo,
    startAdsIfAllowed,
} from "../ads/adsConsent";
import { LOCATION_TASK } from "../run/constants";

const FIRST_LAUNCH_KEY = "first_launch_v1";
const VERSION_KEY = "version_v1";

type Status = "idle" | "running" | "blocked" | "done" | "error";

/** 이미 답한 광고 추적(ATT) 결과를 Facebook SDK 에 알린다. 묻지는 않는다. */
async function syncAdvertiserTracking() {
    if (Platform.OS !== "ios") return;
    const { status } = await getTrackingPermissionsAsync();
    Settings.setAdvertiserTrackingEnabled(status === PermissionStatus.GRANTED);
}

async function stopTrackingAndLiveActivity() {
    try {
        if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
            await Location.stopLocationUpdatesAsync(LOCATION_TASK);
        }
        if (await expoLiveActivity.hasActiveActivities()) {
            await expoLiveActivity.endActivity();
        }
    } catch (e) {
        errorLog("Cleanup error:", e);
    }
}

export async function initAudioModule() {
    try {
        await setAudioModeAsync({
            playsInSilentMode: true,
            interruptionMode: "duckOthers",
            shouldPlayInBackground: true,
        } as any);
    } catch (e) {
        errorLog("Audio module init error:", e);
    }
}

async function bootstrapAnalytics({
    version,
    build,
}: {
    version?: string;
    build?: string;
}) {
    try {
        // app_launched
        trackAmplitude("App Launched", {
            version,
            build,
        });

        // 첫 설치 1회
        const first = await AsyncStorage.getItem(FIRST_LAUNCH_KEY);
        if (!first) {
            // app_install
            trackAmplitude("App Installed", {
                platform: Platform.OS,
                version,
                build,
            });

            const idObj = new amplitude.Identify()
                .setOnce("first_open_at", new Date().toISOString())
                .setOnce("install_version", version ?? "")
                .setOnce("install_build", build ?? "")
                .setOnce("install_platform", Platform.OS);
            amplitude.identify(idObj);

            await AsyncStorage.setItem(FIRST_LAUNCH_KEY, "true");
        }

        // 업데이트 감지
        const lastVersion = await AsyncStorage.getItem(VERSION_KEY);
        if (lastVersion && lastVersion !== version) {
            // app_updated
            trackAmplitude("App Updated", {
                from: lastVersion,
                to: version,
                build,
            });
        }
        await AsyncStorage.setItem(VERSION_KEY, version ?? "");
    } catch (e) {
        errorLog("Analytics bootstrap error:", e);
    }
}

export function useBootstrapApp(
    isLoggedIn: boolean,
    loadedFonts: boolean,
    testMode: boolean = false
) {
    const router = useRouter();
    const [status, setStatus] = useState<Status>("idle");
    const [error, setError] = useState<unknown>(null);

    const version = useMemo(() => Constants.expoConfig?.version, []);
    const build = useMemo(
        () =>
            Constants.expoConfig?.extra?.eas?.buildNumber as string | undefined,
        []
    );

    useEffect(() => {
        if (!loadedFonts) return;

        let cancelled = false;
        const run = async () => {
            setStatus("running");

            try {
                // 초기화
                await Promise.all([
                    initAudioModule(),
                    stopTrackingAndLiveActivity(),
                ]);

                Settings.initializeSDK();

                // 분석 로깅
                await bootstrapAnalytics({ version, build });

                // 라우팅
                if (cancelled) return;
                if (testMode) {
                    devLog("replace to /test");
                    router.replace("/test");
                    // router.replace("/profile/1389/ghosty");
                    return;
                } else if (isLoggedIn) {
                    devLog("replace to /(tabs)/home");
                    // router.replace("/(tabs)/home");
                } else {
                    devLog("replace to /(auth)/login");
                    router.replace("/(auth)/login");
                }

                // 스플래시 종료
                if (!cancelled) setStatus("done");

                // 앱을 켤 때는 권한을 묻지 않는다. 필요한 순간에 하나씩 묻는다.
                //  - 위치: 홈 지도가 열릴 때 (useSplashUntilLocationReady)
                //  - 건강: 러닝을 시작할 때 (useStartRun)
                //  - 알림·광고 추적(ATT): 첫 러닝을 마친 뒤 결과 화면에서
                //    (useAskPermissionsAfterRun)
                // 광고 동의(UMP) 폼도 ATT 창을 띄우므로 여기서는 띄우지 않는다.
                // 로그인했으면 동의 상태만 받아, 이미 받은 동의로 광고를 켠다.
                // 동의 받기 전에도 켜지면 맞춤 광고가 아닐 뿐 보여 줄 수 있다.
                if (isLoggedIn) {
                    runAfterInteractions(async () => {
                        try {
                            await syncAdvertiserTracking();
                        } catch (e) {
                            errorLog("ATT status error:", e);
                        }
                        try {
                            await refreshAdsConsentInfo();
                        } catch (e) {
                            // 받지 못해도 지난번 동의로 광고를 켜 본다.
                            errorLog("Ads consent info error:", e);
                        }
                        await startAdsIfAllowed();
                    });
                }
            } catch (e) {
                errorLog(e);
                if (!cancelled) {
                    setError(e);
                    setStatus("error");
                    // 에러 시에도 스플래시는 닫아줌
                }
            }
        };

        run();
        return () => {
            cancelled = true;
        };
    }, [isLoggedIn, loadedFonts, router, version, build]);

    return { status, error };
}
