import { usePathname, useRootNavigationState } from "expo-router";
import { useMemo } from "react";
import { ADS_ENABLED } from "@/src/features/ads/adsEnabled";

export function useShouldShowAd() {
    const pathname = usePathname();
    const navState = useRootNavigationState();
    const routerReady = !!navState?.key;

    return useMemo(() => {
        // 광고를 꺼 두었으면(adsEnabled) 어디에도 그리지 않는다. 그리지 않으면 광고 요청도 없다.
        if (!ADS_ENABLED) return false;

        // 개발 빌드에서는 광고를 그리지 않는다.
        //
        // 개발 빌드는 TestIds.NATIVE 를 쓰는데, 구글의 테스트 광고 응답이
        // "Native Ad Validator" 라는 검사창을 띄우라는 값을 달고 온다.
        // 네이티브 광고가 그려질 때마다 화면 가운데에 흰 안내창이 떠
        // 작업 중인 화면을 가린다. JS 로 끄는 방법은 없고,
        // app.config.ts 에 GADNativeAdValidatorEnabled: false 를 넣어야 하는데
        // Info.plist 라 다시 빌드해야만 먹는다.
        //
        // 개발 중에 광고 자리를 봐야 하면 이 줄을 잠깐 지우면 된다.
        // 그때는 위 설정을 넣고 다시 빌드해야 검사창이 사라진다.
        if (__DEV__) return false;

        if (!routerReady) return false;
        const showOn = ["notice", "home", "stats", "profile"];
        const hideOn = ["register", "edit", "termDetail"];

        const shouldShow = showOn.some((s) => pathname.includes(s));
        const shouldHide = hideOn.some((s) => pathname.includes(s));
        return shouldShow && !shouldHide;
    }, [routerReady, pathname]);
}
