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
import mobileAds, {
    AdsConsent,
    AdsConsentDebugGeography,
    AdsConsentStatus,
    MaxAdContentRating,
} from "react-native-google-mobile-ads";
import { LOCATION_TASK } from "../run/constants";

const FIRST_LAUNCH_KEY = "first_launch_v1";
const VERSION_KEY = "version_v1";

type Status = "idle" | "running" | "blocked" | "done" | "error";

let ADS_INIT_DONE = false;

// 개발 빌드는 광고를 그리지 않으므로(useShouldShowAd) 광고 동의(UMP) 창을
// EEA 기준으로 강제로 띄우지 않는다. 동의 창을 시험할 때만
// EXPO_PUBLIC_ADS_DEBUG_EEA=true 로 켠다.
const ADS_DEBUG_EEA = __DEV__ && process.env.EXPO_PUBLIC_ADS_DEBUG_EEA === "true";

async function initAds() {
    if (ADS_INIT_DONE) return;
    const testDeviceId = process.env.EXPO_PUBLIC_AD_TEST_DEVICE_ID ?? "";
    try {
        // UMP 동의 정보 요청
        const consentInfo = await AdsConsent.requestInfoUpdate({
            debugGeography: ADS_DEBUG_EEA
                ? AdsConsentDebugGeography.EEA
                : AdsConsentDebugGeography.DISABLED,
            testDeviceIdentifiers: __DEV__
                ? ["EMULATOR", testDeviceId]
                : [testDeviceId],
        });

        // 동의 폼이 필요할 경우 표시
        if (
            consentInfo.isConsentFormAvailable &&
            consentInfo.status === AdsConsentStatus.REQUIRED
        ) {
            const { canRequestAds } =
                await AdsConsent.loadAndShowConsentFormIfRequired();
            if (!canRequestAds) {
                return;
            }
        }

        await mobileAds().setRequestConfiguration({
            maxAdContentRating: MaxAdContentRating.T,
            tagForChildDirectedTreatment: false,
            tagForUnderAgeOfConsent: false,
            testDeviceIdentifiers: __DEV__
                ? ["EMULATOR", testDeviceId]
                : [testDeviceId],
        });

        await mobileAds().initialize();
        ADS_INIT_DONE = true;
    } catch (e) {
        errorLog("AdMob init error:", e);
    }
}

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
                // 광고는 로그인한 뒤에만 초기화해, 광고 동의(UMP) 창이 로그인 화면에
                // 뜨지 않게 한다. ATT 전에 받은 광고는 맞춤 광고가 아닐 뿐 보여 줄 수 있다.
                if (isLoggedIn) {
                    runAfterInteractions(async () => {
                        try {
                            await syncAdvertiserTracking();
                        } catch (e) {
                            errorLog("ATT status error:", e);
                        }
                        await initAds();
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
