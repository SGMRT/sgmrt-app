import { errorLog } from "@/src/utils/devLog";
import mobileAds, {
    AdsConsent,
    AdsConsentDebugGeography,
    AdsConsentInfoOptions,
    MaxAdContentRating,
} from "react-native-google-mobile-ads";
import { ADS_ENABLED } from "./adsEnabled";

// 개발 빌드는 광고를 그리지 않으므로(useShouldShowAd) 광고 동의(UMP) 창을
// EEA 기준으로 강제로 띄우지 않는다. 동의 창을 시험할 때만
// EXPO_PUBLIC_ADS_DEBUG_EEA=true 로 켠다.
const ADS_DEBUG_EEA =
    __DEV__ && process.env.EXPO_PUBLIC_ADS_DEBUG_EEA === "true";

let adsStarted = false;

function testDeviceIdentifiers(): string[] {
    const testDeviceId = process.env.EXPO_PUBLIC_AD_TEST_DEVICE_ID ?? "";
    return __DEV__ ? ["EMULATOR", testDeviceId] : [testDeviceId];
}

function consentInfoOptions(): AdsConsentInfoOptions {
    return {
        debugGeography: ADS_DEBUG_EEA
            ? AdsConsentDebugGeography.EEA
            : AdsConsentDebugGeography.DISABLED,
        testDeviceIdentifiers: testDeviceIdentifiers(),
    };
}

/**
 * 광고 동의 상태만 새로 받는다. 동의 폼은 띄우지 않는다.
 *
 * AdMob 에 ATT 메시지를 설정해 두면 동의 폼이 안내 화면에 이어 ATT 창까지
 * 띄운다. 그래서 폼은 앱을 켤 때가 아니라 첫 러닝을 마친 뒤에
 * (gatherAdsConsent) 띄운다.
 */
export async function refreshAdsConsentInfo(): Promise<void> {
    if (!ADS_ENABLED) return;
    await AdsConsent.requestInfoUpdate(consentInfoOptions());
}

/**
 * 필요한 동의 폼(유럽 개인정보 동의, ATT 안내와 ATT 창)을 띄운다.
 * 러닝을 마친 뒤 알림 다음에 부른다.
 */
export async function gatherAdsConsent(): Promise<void> {
    if (!ADS_ENABLED) return;
    await AdsConsent.gatherConsent(consentInfoOptions());
}

/**
 * 동의가 갖춰졌으면(canRequestAds) 광고 SDK 를 켠다. 한 번만 켠다.
 * 동의를 아직 받지 못했으면 켜지 않고, 동의를 받은 뒤 다시 부르면 켠다.
 */
export async function startAdsIfAllowed(): Promise<boolean> {
    if (!ADS_ENABLED) return false;
    if (adsStarted) return true;
    try {
        const { canRequestAds } = await AdsConsent.getConsentInfo();
        if (!canRequestAds) return false;

        await mobileAds().setRequestConfiguration({
            maxAdContentRating: MaxAdContentRating.T,
            tagForChildDirectedTreatment: false,
            tagForUnderAgeOfConsent: false,
            testDeviceIdentifiers: testDeviceIdentifiers(),
        });
        await mobileAds().initialize();
        adsStarted = true;
        return true;
    } catch (e) {
        errorLog("AdMob init error:", e);
        return false;
    }
}
