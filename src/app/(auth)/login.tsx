import { Logo } from "@/assets/icons/icons";
import { AppleIcon, KakaoIcon } from "@/assets/svgs/svgs";
import { getUserInfo, signIn } from "@/src/apis";
import { queryKeys } from "@/src/apis/queryKeys";
import { GetUserInfoResponse } from "@/src/apis/types/user";
import LoginButton from "@/src/components/sign/LoginButton";
import { LoadingLayer, showToast } from "@/src/components/ui";
import { useAuthStore } from "@/src/store/authState";
import { devLog, errorLog } from "@/src/utils/devLog";
import { trackAmplitude } from "@/src/utils/trackAmplitude";
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import * as amplitude from "@amplitude/analytics-react-native";
import {
    AuthCredential,
    getAuth,
    signInWithCredential,
} from "@react-native-firebase/auth";
import {
    getCrashlytics,
    setAttributes,
    setUserId,
} from "@react-native-firebase/crashlytics";
import { initializeKakaoSDK } from "@react-native-kakao/core";
import { login as kakaoLogin } from "@react-native-kakao/user";
import * as Sentry from "@sentry/react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { SplashScreen, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Platform, StyleSheet, View } from "react-native";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
import { screenGutter } from "@/src/design-system/tokens/layout";
import {
    SafeAreaView,
    useSafeAreaInsets,
} from "react-native-safe-area-context";

let loginInFlight = false;

export default function Login() {
    const router = useRouter();
    const { login } = useAuthStore();
    const { bottom } = useSafeAreaInsets();
    const queryClient = useQueryClient();

    const [loadingProvider, setLoadingProvider] = useState<
        null | "kakao" | "apple"
    >(null);

    useEffect(() => {
        initializeKakaoSDK(process.env.EXPO_PUBLIC_KAKAO_APP_KEY ?? "");
        SplashScreen.hideAsync();
    }, []);

    const doLogin = async (args: {
        providerId: string;
        token: string;
        secret: string;
    }) => {
        if (loginInFlight) return;
        loginInFlight = true;
        try {
            await handleLogin({
                ...args,
                login,
                bottom,
                queryClient,
            })
                .then(() => router.replace("/(tabs)/home"))
                .catch((err) => {
                    if (err.needsSignup) {
                        router.push("/(auth)/register");
                    }
                });
        } finally {
            loginInFlight = false;
        }
    };

    return (
        <>
            {loadingProvider && <LoadingLayer />}
            <SafeAreaView style={styles.container}>
                <Image source={Logo} style={styles.logo} resizeMode="contain" />
                <View
                    style={{
                        gap: spacing[8],
                        width: "100%",
                        paddingHorizontal: screenGutter,
                    }}
                >
                    <LoginButton
                        text="카카오로 시작하기"
                        provider="kakao"
                        icon={<KakaoIcon />}
                        onPress={async () => {
                            if (loadingProvider) return;

                            try {
                                const resp = await kakaoLogin();
                                setLoadingProvider("kakao");
                                if (!resp.idToken) {
                                    errorLog("[login] kakao: no idToken");
                                    showToast(
                                        "error",
                                        "카카오 로그인 실패",
                                        bottom
                                    );
                                    return;
                                }
                                await doLogin({
                                    providerId: "oidc.kakao",
                                    token: resp.idToken,
                                    secret: resp.accessToken,
                                });
                            } catch (e) {
                                // 토스트만 띄우면 카카오가 왜 거절했는지(code·message)를 알 길이 없다.
                                errorLog("[login] kakao failed", errorCode(e), e);
                                showToast("error", "카카오 로그인 실패", bottom);
                            } finally {
                                setLoadingProvider(null);
                            }
                        }}
                    />
                    {Platform.OS === "ios" && (
                        <LoginButton
                            text="애플로 시작하기"
                            provider="apple"
                            icon={<AppleIcon />}
                            disabled={loadingProvider !== null}
                            onPress={async () => {
                                if (loadingProvider) return;

                                try {
                                    const resp =
                                        await AppleAuthentication.signInAsync({
                                            requestedScopes: [
                                                AppleAuthentication
                                                    .AppleAuthenticationScope
                                                    .FULL_NAME,
                                                AppleAuthentication
                                                    .AppleAuthenticationScope
                                                    .EMAIL,
                                            ],
                                        });
                                    setLoadingProvider("apple");
                                    if (!resp.identityToken) {
                                        errorLog(
                                            "[login] apple: no identityToken"
                                        );
                                        showToast(
                                            "error",
                                            "애플 로그인 실패",
                                            bottom
                                        );
                                        return;
                                    }
                                    await doLogin({
                                        providerId: "apple.com",
                                        token: resp.identityToken,
                                        secret: resp.authorizationCode ?? "",
                                    });
                                } catch (e) {
                                    errorLog(
                                        "[login] apple failed",
                                        errorCode(e),
                                        e
                                    );
                                    showToast(
                                        "error",
                                        "애플 로그인 실패",
                                        bottom
                                    );
                                } finally {
                                    setLoadingProvider(null);
                                }
                            }}
                        />
                    )}
                </View>
            </SafeAreaView>
        </>
    );
}

// 카카오·애플 네이티브 모듈은 거절 이유를 Error.code 에 담는다(InvalidGrant 등).
function errorCode(e: unknown): unknown {
    return typeof e === "object" && e !== null && "code" in e
        ? e.code
        : undefined;
}

async function handleLogin({
    providerId,
    token,
    secret,
    login,
    bottom,
    queryClient,
}: {
    providerId: string;
    token: string;
    secret?: string;
    login: (accessToken: string, refreshToken: string, uuid: string) => void;
    bottom: number;
    queryClient: QueryClient;
}) {
    try {
        // RNFB 26부터 plain object 대신 AuthCredential을 받는다. 네이티브로는 여전히
        // providerId·token·secret만 넘어가므로 동작은 그대로다.
        const credential = await signInWithCredential(
            getAuth(),
            new AuthCredential(providerId, providerId, token, secret ?? "")
        );

        Sentry.setUser({
            id: credential.user.uid,
            provider: providerId,
            email: credential.user.email ?? "",
        });

        const crashlytics = getCrashlytics();
        setUserId(crashlytics, credential.user.uid);
        setAttributes(crashlytics, {
            provider: providerId,
            email: credential.user.email ?? "",
        });

        const res = await signIn({
            idToken: await credential.user.getIdToken(),
        });

        login(res.accessToken, res.refreshToken, res.uuid);

        amplitude.setUserId(credential.user.uid);
        amplitude.identify(
            new amplitude.Identify()
                .set("server_uuid", res.uuid)
                .set("provider", providerId)
        );

        // React Query 캐시에 사용자 정보 저장
        const userInfo = await getUserInfo();
        queryClient.setQueryData<GetUserInfoResponse>(
            queryKeys.user.info(),
            userInfo
        );

        // signin
        trackAmplitude("Sign In", { provider: providerId });
    } catch (err: any) {
        devLog(err);
        if (err?.response?.status !== 404) {
            showToast("error", "로그인에 실패했습니다.", bottom);
            throw err;
        } else {
            // signup_start
            trackAmplitude("Start Sign Up", { provider: providerId });
            throw { needsSignup: true };
        }
    }
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: darkTheme.uiBackground,
        flex: 1,
        alignItems: "center",
        justifyContent: "space-between",
        paddingTop: 20,
        width: "100%",
    },
    logo: {
        width: 274.75,
        height: 63.44,
        flex: 1,
    },
});
