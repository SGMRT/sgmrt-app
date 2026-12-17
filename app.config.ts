const isStaging = process.env.EAS_BUILD_PROFILE === "staging";

const config = {
    expo: {
        name: "고스트러너",
        slug: "ghostrunner",
        // SDK 58로 네이티브가 바뀌었다. runtimeVersion이 appVersion을 따르므로
        // 버전을 올려야 SDK 53 바이너리(1.0.5)와 OTA가 서로 섞이지 않는다.
        version: "1.0.6",
        orientation: "portrait",
        icon: isStaging
            ? "./assets/images/icon-staging.png"
            : "./assets/images/icon.png",
        scheme: "ghostrunner",
        userInterfaceStyle: "automatic",
        extra: {
            eas: {
                projectId: "2cb16511-b095-499b-b82f-be1d7afaeea4",
            },
            criticalIndex: Number(process.env.CRITICAL_INDEX ?? 0),
            defaultChannel: process.env.UPDATE_CHANNEL ?? "main",
        },
        owner: "sgmrt",
        splash: {
            backgroundColor: "#111111",
        },
        ios: {
            bundleIdentifier: "com.sgmrt.ghostrunner",
            infoPlist: {
                ITSAppUsesNonExemptEncryption: false,
                NSSupportsLiveActivities: true,
                NSAppTransportSecurity: {
                    NSAllowsArbitraryLoads: true,
                },
                UIDesignRequiresCompatibility: true,
            },
            googleServicesFile:
                process.env.GOOGLE_SERVICES_INFO ??
                "./GoogleService-Info.plist",
            usesAppleSignIn: true,
            appleTeamId: "365VK6PJ7V",
            entitlements: {
                "com.apple.security.application-groups": [
                    "group.com.sgmrt.ghostrunner",
                ],
                "com.apple.developer.healthkit": true,
                "com.apple.developer.healthkit.background-delivery": true,
            },
        },
        android: {
            package: "com.sgmrt.ghostrunner",
            adaptiveIcon: {
                foregroundImage: "./assets/images/adaptive-icon.png",
                backgroundColor: "#e2ff00",
            },
            googleServicesFile:
                process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
        },
        updates: {
            url: "https://u.expo.dev/2cb16511-b095-499b-b82f-be1d7afaeea4",
            checkAutomatically: "NEVER",
        },
        runtimeVersion: {
            policy: "appVersion",
        },
        plugins: [
            "expo-router",
            [
                "expo-splash-screen",
                {
                    image: "./assets/icons/logo.png",
                    resizeMode: "contain",
                    backgroundColor: "#111111",
                    imageWidth: 257,
                },
            ],
            [
                "expo-location",
                {
                    locationWhenInUsePermission:
                        "러닝 중 경로 추적과 페이스 계산을 위해 기기의 위치 정보를 사용합니다. 백그라운드에서도 기록을 이어서 저장합니다.",
                    locationAlwaysAndWhenInUsePermission:
                        "러닝 중 경로 추적과 페이스 계산을 위해 기기의 위치 정보를 사용합니다. 백그라운드에서도 기록을 이어서 저장합니다.",
                    isIosBackgroundLocationEnabled: true,
                    isAndroidBackgroundLocationEnabled: true,
                },
            ],
            [
                "@rnmapbox/maps",
                {
                    // Mapbox SDK 를 받는 데 더는 다운로드 토큰이 필요 없다(rnmapbox 10.3).
                    // 예전 옵션은 토큰을 생성되는 Podfile 에 그대로 적어 넣었다.
                    RNMapboxMapsVersion: "11.33.0",
                },
            ],
            [
                "expo-sensors",
                {
                    motionPermission:
                        "보폭·케이던스 등 활동 분석과 고도 보정을 위해 모션·피트니스 데이터를 사용합니다.",
                },
            ],
            [
                "expo-secure-store",
                {
                    configureAndroidBackup: true,
                    faceIdPermission:
                        "사용자의 민감한 정보를 안전하게 저장하고 활용하기 위해 보안 권한이 필요합니다.",
                },
            ],
            [
                "@react-native-firebase/app",
                {
                    // RNFB 26은 Firebase를 SPM으로 받는 게 기본인데, SPM 패키지는
                    // useFrameworks: "static"과 함께 쓰면 링크 때 심볼이 겹친다.
                    // 지금까지처럼 CocoaPods로 받는다.
                    ios: { disableSPM: true },
                },
            ],
            "@react-native-firebase/auth",
            "@react-native-firebase/crashlytics",
            [
                "expo-build-properties",
                {
                    ios: {
                        useFrameworks: "static",
                        // Xcode 26 은 iOS 15 미만을 지원하지 않는다.
                        // 일부 서드파티 Pod 가 12.0 을 지정하고 있어 명시적으로 올린다.
                        deploymentTarget: "16.4",
                        // dev client 네트워크 인스펙터는 모든 요청을 가로채는데, 업로드 진행 콜백을
                        // 원래 세션의 delegate 큐가 아닌 자기 큐에서 바로 불러 Alamofire 의
                        // dispatchPrecondition 을 깨뜨린다. 카카오 SDK 토큰 요청(POST)에서 앱이 죽어 끈다.
                        networkInspector: false,
                        forceStaticLinking: [
                            "RNFBApp",
                            "RNFBAuth",
                            "RNFBFirestore",
                        ],
                    },
                    android: {
                        extraMavenRepos: [
                            "https://devrepo.kakao.com/nexus/content/groups/public/",
                        ],
                    },
                },
            ],
            "expo-apple-authentication",
            [
                "@react-native-kakao/core",
                {
                    nativeAppKey: "64152404b18a24bc4102db5c38d50def",
                    android: {
                        authCodeHandlerActivity: true,
                    },
                    ios: {
                        handleKakaoOpenUrl: true,
                    },
                },
            ],
            [
                "expo-image-picker",
                {
                    photosPermission:
                        "프로필 사진 설정과 러닝 기록 공유를 위해 사진첩에 접근합니다.",
                },
            ],
            "@bacons/apple-targets",
            [
                "@sentry/react-native/expo",
                {
                    url: "https://sentry.io/",
                    project: "react-native",
                    organization: "sogogimaratang",
                    setCommits: "auto",
                },
            ],
            "expo-audio",
            "react-native-audio-api",
            [
                "react-native-share",
                {
                    ios: ["fb", "instagram", "twitter", "tiktoksharesdk"],
                    android: [
                        "com.facebook.katana",
                        "com.instagram.android",
                        "com.twitter.android",
                        "com.zhiliaoapp.musically",
                    ],
                    enableBase64ShareAndroid: true,
                },
            ],
            [
                "react-native-google-mobile-ads",
                {
                    androidAppId: process.env.ADS_ANDROID_APP_ID || "dev",
                    iosAppId: process.env.ADS_IOS_APP_ID || "dev",
                    skAdNetworkItems: [
                        "cstr6suwn9.skadnetwork",
                        "4fzdc2evr5.skadnetwork",
                        "2fnua5tdw4.skadnetwork",
                        "ydx93a7ass.skadnetwork",
                        "p78axxw29g.skadnetwork",
                        "v72qych5uu.skadnetwork",
                        "ludvb6z3bs.skadnetwork",
                        "cp8zw746q7.skadnetwork",
                        "3sh42y64q3.skadnetwork",
                        "c6k4g5qg8m.skadnetwork",
                        "s39g8k73mm.skadnetwork",
                        "3qy4746246.skadnetwork",
                        "f38h382jlk.skadnetwork",
                        "hs6bdukanm.skadnetwork",
                        "mlmmfzh3r3.skadnetwork",
                        "v4nxqhlyqp.skadnetwork",
                        "wzmmz9fp6w.skadnetwork",
                        "su67r6k2v3.skadnetwork",
                        "yclnxrl5pm.skadnetwork",
                        "t38b2kh725.skadnetwork",
                        "7ug5zh24hu.skadnetwork",
                        "gta9lk7p23.skadnetwork",
                        "vutu7akeur.skadnetwork",
                        "y5ghdn5j9k.skadnetwork",
                        "v9wttpbfk9.skadnetwork",
                        "n38lu8286q.skadnetwork",
                        "47vhws6wlr.skadnetwork",
                        "kbd757ywx3.skadnetwork",
                        "9t245vhmpl.skadnetwork",
                        "a2p9lx4jpn.skadnetwork",
                        "22mmun2rn5.skadnetwork",
                        "44jx6755aq.skadnetwork",
                        "k674qkevps.skadnetwork",
                        "4468km3ulz.skadnetwork",
                        "2u9pt9hc89.skadnetwork",
                        "8s468mfl3y.skadnetwork",
                        "klf5c3l5u5.skadnetwork",
                        "ppxm28t8ap.skadnetwork",
                        "kbmxgpxpgc.skadnetwork",
                        "uw77j35x4d.skadnetwork",
                        "578prtvx9j.skadnetwork",
                        "4dzt52r2t5.skadnetwork",
                        "tl55sbb4fm.skadnetwork",
                        "c3frkrj4fj.skadnetwork",
                        "e5fvkxwrpn.skadnetwork",
                        "8c4e2ghe7u.skadnetwork",
                        "3rd42ekr43.skadnetwork",
                        "97r2b46745.skadnetwork",
                        "3qcr597p9d.skadnetwork",
                    ],

                    // iOS: ATT 권한 문구
                    userTrackingUsageDescription:
                        "앱 이용 통계를 기반으로 한 맞춤형 광고를 제공하기 위해 기기 식별자 사용에 동의할 수 있습니다. 동의 여부와 관계없이 기본 기능은 이용할 수 있습니다.",
                },
            ],
            "expo-notifications",
            [
                "expo-tracking-transparency",
                {
                    userTrackingUsageDescription:
                        "앱 이용 통계를 기반으로 한 맞춤형 광고를 제공하기 위해 기기 식별자 사용에 동의할 수 있습니다. 동의 여부와 관계없이 기본 기능은 이용할 수 있습니다.",
                },
            ],
            [
                "@kingstinct/react-native-healthkit",
                {
                    NSHealthShareUsageDescription:
                        "운동 거리와 심박수 등의 기록을 애플 건강 앱에서 확인할 수 있도록 건강 데이터를 불러옵니다.",
                    NSHealthUpdateUsageDescription:
                        "고스트러너에서 측정한 운동 기록을 애플 건강 앱에 저장하여 다른 앱에서도 확인할 수 있습니다.",
                    background: true,
                },
            ],
            [
                "react-native-fbsdk-next",
                {
                    appID: process.env.FB_APP_ID || "dev",
                    displayName: "ghostrun",
                    scheme: process.env.FB_SCHEME || "dev",
                    clientToken: process.env.FB_CLIENT_TOKEN || "dev",
                    advertiserIDCollectionEnabled: true,
                    autoLogAppEventsEnabled: true,
                    iosUserTrackingPermission:
                        "앱 이용 통계를 기반으로 한 맞춤형 광고를 제공하기 위해 기기 식별자 사용에 동의할 수 있습니다. 동의 여부와 관계없이 기본 기능은 이용할 수 있습니다.",
                },
            ],
            "expo-font",
            "./plugins/withFmtConstevalFix",
            "./plugins/withPodsDeploymentTarget",
            "./plugins/withFirebaseConfigure",
        ],
        experiments: {
            typedRoutes: true,
        },
    },
};

export default config;
