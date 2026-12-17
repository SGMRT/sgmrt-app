import axios from "axios";
import { router } from "expo-router";
import { useAuthStore } from "../store/authState";
import {
    captureError,
    normalizeRoute,
    ERROR_PRIORITY,
    type ErrorPriority,
} from "../utils/sentryTools";

// 응답 없이 끝난 요청: 오프라인, 클라이언트 타임아웃, 취소.
// 서버나 앱 코드가 아니라 기기 네트워크 사정이라 Sentry로 보내지 않는다.
const CONNECTIVITY_ERROR_CODES = new Set([
    "ERR_NETWORK",
    "ECONNABORTED",
    "ETIMEDOUT",
    "ERR_CANCELED",
]);

export function isConnectivityFailure(error: unknown): boolean {
    if (axios.isCancel(error)) return true;
    const code = (error as { code?: unknown } | null)?.code;
    return typeof code === "string" && CONNECTIVITY_ERROR_CODES.has(code);
}

const redactBearer = (v?: string) =>
    v ? v.replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [REDACTED]") : "";

function setMasked(headers?: any) {
    if (!headers) return;
    const raw = headers.Authorization ?? headers.authorization;
    const masked = redactBearer(raw);
    if (!masked) return;

    if (typeof headers.set === "function") {
        headers.set("Authorization", masked);
    } else {
        headers.Authorization = masked;
        if ("authorization" in headers) headers.authorization = masked;
    }
}

/**
 * 호출부로 돌려보낼 오류의 Authorization 헤더를 가린다.
 * 오류 객체는 errorLog(개발 콘솔)·Sentry로 넘어갈 수 있으니 reject하는 모든 길에서 부른다.
 * 401 재시도는 같은 cfg로 다시 요청하므로 재시도 전에는 부르지 않는다.
 */
function maskAuthorization(error: any) {
    setMasked(error?.config?.headers);
    setMasked(error?.response?.config?.headers);
}

function rejectMasked(error: unknown) {
    maskAuthorization(error);
    return Promise.reject(error);
}

let refreshingPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
    if (!refreshingPromise) {
        const { refreshToken } = useAuthStore.getState();
        refreshingPromise = server
            .post(
                "auth/reissue",
                {},
                {
                    headers: { Authorization: `Bearer ${refreshToken}` },
                    canRetry: false,
                    withAuth: false,
                    timeout: 10000,
                }
            )
            .then((res) => {
                const {
                    uuid,
                    accessToken,
                    refreshToken: newRefresh,
                } = res.data;
                useAuthStore.getState().login(accessToken, newRefresh, uuid);
                return accessToken;
            })
            .catch((e) => {
                // refresh 실패 → 강제 로그아웃
                useAuthStore.getState().logout();
                router.dismissAll();
                router.replace("/(auth)/login");
                throw e;
            })
            .finally(() => {
                refreshingPromise = null;
            });
    }
    return refreshingPromise;
}

function withVersionPath(url: string | undefined, version: "v1" | "v2") {
    if (!url) return `/${version}/`;
    if (/^https?:\/\//i.test(url)) return url;
    const trimmed = url.replace(/^\/+/, "");
    if (/^(v1|v2)(\/|$)/.test(trimmed)) {
        return `/${trimmed}`;
    }
    return `/${version}/${trimmed}`;
}
declare module "axios" {
    interface AxiosRequestConfig {
        canRetry?: boolean;
        retryCount?: number;
        withAuth?: boolean;
        apiVersion?: "v1" | "v2";
    }
}

const apiUrl = __DEV__
    ? process.env.EXPO_PUBLIC_DEV_API_URL
    : process.env.EXPO_PUBLIC_API_URL;

const server = axios.create({
    baseURL: apiUrl,
    headers: {
        "Content-Type": "application/json",
    },
    timeout: 30000,
    canRetry: true,
});

server.interceptors.request.use((config) => {
    if (config.canRetry === undefined) config.canRetry = true;
    if (config.retryCount === undefined) config.retryCount = 0;
    if (config.withAuth === undefined) config.withAuth = true;
    if (config.apiVersion === undefined) config.apiVersion = "v1";

    config.url = withVersionPath(config.url, config.apiVersion);

    const { accessToken } = useAuthStore.getState();
    if (accessToken && config.withAuth) {
        config.headers.Authorization = `Bearer ${accessToken}`;
    }
    // FormData 전송 시에는 Axios가 boundary를 포함한 헤더를 설정할 수 있도록 강제로 제거
    if (
        typeof FormData !== "undefined" &&
        config.data instanceof FormData &&
        config.headers["Content-Type"]
    ) {
        delete config.headers["Content-Type"];
    }
    // 그 외에는 기본값을 JSON으로 설정
    if (
        !(typeof FormData !== "undefined" && config.data instanceof FormData) &&
        config.headers["Content-Type"] === undefined
    ) {
        config.headers["Content-Type"] = "application/json";
    }
    return config;
});

server.interceptors.response.use(
    (response) => response,
    async (error) => {
        // 네트워크 에러나 CORS 등 response 없는 케이스 가드
        const status = error?.response?.status;
        const cfg = error?.config ?? {};
        cfg.retryCount = cfg.retryCount ?? 0;
        cfg.canRetry = cfg.canRetry ?? true;
        cfg.withAuth = cfg.withAuth ?? true;

        // 401 처리
        if (status === 401) {
            // refresh 자체 실패면 바로 로그아웃된 상태이므로 reject
            // (refresh 요청에는 canRetry:false 로 보냈으니 여기로 안 옴)
            if (cfg.canRetry && cfg.retryCount < 1) {
                try {
                    await refreshAccessToken();
                    cfg.retryCount += 1;
                    return server.request(cfg);
                } catch (e) {
                    return rejectMasked(e);
                }
            } else {
                useAuthStore.getState().logout();
                return rejectMasked(error);
            }
        }

        // 여기부터는 재시도하지 않으니 먼저 토큰을 가린다 (Sentry 보고 여부와 무관)
        setMasked(cfg?.headers);
        maskAuthorization(error);

        if (typeof status === "number" && status >= 400 && status < 500) {
            return Promise.reject(error);
        }

        if (status === undefined && isConnectivityFailure(error)) {
            return Promise.reject(error);
        }

        try {

            const method = cfg?.method?.toUpperCase?.() || "";
            const url = cfg?.url || "";
            const route = normalizeRoute(url);
            const apiVersion = cfg?.apiVersion || "v1";

            const tags: Record<string, string> = {
                apiVersion,
                "api.method": method,
                "api.route": route,
                "api.response.status": String(status ?? ""),
            };

            const extras: Record<string, any> = {
                request: {
                    url,
                    method,
                    params: cfg?.params,
                    data: cfg?.data,
                    headers: {
                        Authorization: cfg?.headers?.Authorization,
                        "Content-Type": cfg?.headers?.["Content-Type"],
                        cookie: cfg?.headers?.cookie ?? cfg?.headers?.Cookie,
                    },
                },
                response: {
                    status,
                    data: error?.response?.data,
                    headers: error?.response?.headers,
                },
            };

            if (error?.response?.data?.message && error?.response?.data?.code) {
                error.message = `[${error.response.data.code}] ${error.response.data.message}`;
            }

            // 상태코드별 우선순위 결정
            const getPriorityByStatus = (
                statusCode: number | undefined
            ): ErrorPriority => {
                if (!statusCode) return ERROR_PRIORITY.MEDIUM;
                if (statusCode === 500) return ERROR_PRIORITY.HIGH; // 서버 내부 에러
                if (statusCode === 502 || statusCode === 503)
                    return ERROR_PRIORITY.MEDIUM; // 일시적
                if (statusCode === 504) return ERROR_PRIORITY.LOW; // 타임아웃
                return ERROR_PRIORITY.MEDIUM;
            };

            captureError(
                "apis.instance",
                error,
                extras,
                tags,
                getPriorityByStatus(status)
            );
        } catch {
            /* no-op */
        }

        return Promise.reject(error);
    }
);

export default server;

export function requestV1<T = any>(cfg: import("axios").AxiosRequestConfig) {
    return server.request<T>({ ...cfg, apiVersion: "v1" });
}
export function requestV2<T = any>(cfg: import("axios").AxiosRequestConfig) {
    return server.request<T>({ ...cfg, apiVersion: "v2" });
}
