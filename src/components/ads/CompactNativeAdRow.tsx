import { errorLog } from "@/src/utils/devLog";
import { useEffect, useRef, useState } from "react";
import {
    Image,
    Platform,
    StyleSheet,
    View,
    ViewStyle,
} from "react-native";
import { runAfterInteractions } from "@/src/utils/runAfterInteractions";
import {
    AdsConsent,
    AdsConsentStatus,
    NativeAd,
    NativeAdChoicesPlacement,
    NativeAdView,
    NativeAsset,
    NativeAssetType,
    NativeMediaAspectRatio,
    TestIds,
} from "react-native-google-mobile-ads";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Typography } from "@/src/components/ui";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";

type Props = { style?: ViewStyle };
const AD_UNIT_ID = __DEV__
    ? TestIds.NATIVE
    : Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_AD_IOS_NATIVE_BANNER_KEY || ""
    : process.env.EXPO_PUBLIC_AD_ANDROID_NATIVE_BANNER_KEY || "";

export default function CompactNativeAdRow({ style }: Props) {
    const [ad, setAd] = useState<NativeAd | null>(null);
    const [isViewReady, setIsViewReady] = useState(false);
    const [isLayoutReady, setIsLayoutReady] = useState(false);
    const { bottom } = useSafeAreaInsets();
    const isMountedRef = useRef(true);

    useEffect(() => {
        isMountedRef.current = true;
        let createdAd: NativeAd | null = null;

        if (!AD_UNIT_ID) return;

        AdsConsent.getConsentInfo().then((info) => {
            if (!isMountedRef.current) return;
            // 동의를 받지 못했으면(새 사용자는 첫 러닝 전까지) 요청하지 않는다.
            // 비맞춤 광고(npa)도 요청은 요청이다. 광고 SDK 도 이때는 켜지 않는다.
            if (!info.canRequestAds) return;

            const npa = info.status !== AdsConsentStatus.OBTAINED;

            NativeAd.createForAdRequest(AD_UNIT_ID, {
                aspectRatio: NativeMediaAspectRatio.LANDSCAPE,
                adChoicesPlacement: NativeAdChoicesPlacement.TOP_RIGHT,
                startVideoMuted: true,
                requestNonPersonalizedAdsOnly: npa,
            })
                .then((a) => {
                    if (!isMountedRef.current) {
                        a.destroy?.();
                        return;
                    }
                    createdAd = a;
                    setAd(a);
                })
                .catch((e) => {
                    if (!isMountedRef.current) return;
                    errorLog(e);
                });
        });

        return () => {
            isMountedRef.current = false;
            // 먼저 상태를 false로 설정하여 NativeAsset 렌더링 중지
            setIsViewReady(false);
            setIsLayoutReady(false);
            // 충분한 시간 후에 ad를 정리 (NativeAsset 등록 해제 대기)
            setTimeout(() => {
                createdAd?.destroy?.();
            }, 100);
        };
    }, []);

    // NativeAdView의 레이아웃이 완료된 후 NativeAsset을 렌더링하도록 지연
    useEffect(() => {
        if (!ad || !isLayoutReady || !isMountedRef.current) {
            setIsViewReady(false);
            return;
        }

        // 레이아웃 완료 후 추가로 한 프레임 대기
        const handle = runAfterInteractions(() => {
            if (isMountedRef.current && isLayoutReady) {
                setIsViewReady(true);
            }
        });

        return () => {
            handle.cancel();
        };
    }, [ad, isLayoutReady]);

    const handleLayout = () => {
        if (isMountedRef.current) {
            setIsLayoutReady(true);
        }
    };

    if (!ad)
        return (
            <View
                style={{
                    height: 32,
                    marginTop: -10,
                    marginBottom: bottom,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                }}
            >
                <Typography variant="advertiser" color="gray20">
                    GhostRunner
                </Typography>
                <Typography variant="caption1" color="gray20">
                    바로 지금 어제의 나를 뛰어넘어 보세요!
                </Typography>
            </View>
        );

    return (
        ad && (
            <NativeAdView
                nativeAd={ad}
                style={[styles.container, style, { marginBottom: bottom }]}
                onLayout={handleLayout}
            >
                {/* AD 배지 (자산 아님) */}
                <View style={styles.badge}>
                    <Typography variant="advertiser" color="white">
                        AD
                    </Typography>
                </View>

                {isViewReady && (
                    <>
                        {/* 이미지 */}
                        {ad.icon?.url && (
                            <NativeAsset assetType={NativeAssetType.ICON}>
                                <Image
                                    source={{ uri: ad.icon?.url }}
                                    style={styles.icon}
                                />
                            </NativeAsset>
                        )}

                        {/* 텍스트 라인 */}
                        <View style={styles.textLine}>
                            {ad.advertiser ? (
                                <NativeAsset
                                    assetType={NativeAssetType.ADVERTISER}
                                >
                                    <Typography
                                        variant="advertiser"
                                        color="white"
                                        numberOfLines={1}
                                        ellipsizeMode="tail"
                                    >
                                        {ad.advertiser}
                                        {": "}
                                    </Typography>
                                </NativeAsset>
                            ) : null}
                            <NativeAsset assetType={NativeAssetType.HEADLINE}>
                                <Typography
                                    variant="caption1"
                                    color="gray20"
                                    numberOfLines={1}
                                    ellipsizeMode="tail"
                                >
                                    {ad.headline}
                                </Typography>
                            </NativeAsset>
                        </View>

                        {/* CTA */}
                        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
                            <Typography
                                variant="caption1"
                                color="black"
                                numberOfLines={1}
                                style={styles.cta}
                            >
                                {ad.callToAction}
                            </Typography>
                        </NativeAsset>
                    </>
                )}
            </NativeAdView>
        )
    );
}

const styles = StyleSheet.create({
    container: {
        marginTop: -10,
        marginLeft: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: darkTheme.uiBackground,
    },
    badge: {
        width: 28,
        height: 18,
        borderRadius: radius.full,
        backgroundColor: darkTheme.ui02,
        alignItems: "center",
        justifyContent: "center",
    },
    textLine: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 32,
        overflow: "hidden",
        flex: 1,
        flexShrink: 1,
    },
    cta: {
        flexShrink: 0,
        marginLeft: "auto",
        backgroundColor: darkTheme.ui04,
        paddingHorizontal: 4,
        borderRadius: radius.md,
        marginRight: spacing[16],
    },
    icon: {
        width: 20,
        height: 20,
        borderRadius: radius.sm,
    },
});
