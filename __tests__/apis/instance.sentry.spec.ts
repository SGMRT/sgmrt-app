import server from "@/src/apis/instance";
import { useAuthStore } from "@/src/store/authState";
import { captureError } from "@/src/utils/sentryTools";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import MockAdapter from "axios-mock-adapter";

jest.mock("@/src/utils/sentryTools", () => ({
    ...jest.requireActual("@/src/utils/sentryTools"),
    captureError: jest.fn(),
}));

describe("API 오류의 Sentry 보고", () => {
    let mock: MockAdapter;

    beforeEach(() => {
        mock = new MockAdapter(server);
        (captureError as jest.Mock).mockClear();
    });

    afterEach(() => {
        mock.reset();
    });

    test("오프라인(Network Error)은 보내지 않는다", async () => {
        // axios XHR 어댑터는 오프라인일 때 ERR_NETWORK 코드를 붙인다.
        // mock 어댑터의 networkError()는 코드를 안 붙여서 직접 만든다.
        mock.onGet("/v1/notices").reply((config) => {
            throw new AxiosError(
                "Network Error",
                AxiosError.ERR_NETWORK,
                config as InternalAxiosRequestConfig,
            );
        });

        await expect(server.get("/notices")).rejects.toThrow("Network Error");
        expect(captureError).not.toHaveBeenCalled();
    });

    test("클라이언트 타임아웃은 보내지 않는다", async () => {
        mock.onGet("/v1/notices").timeout();

        await expect(server.get("/notices")).rejects.toThrow(/timeout/);
        expect(captureError).not.toHaveBeenCalled();
    });

    test("취소한 요청은 보내지 않는다", async () => {
        mock.onGet("/v1/notices").reply(200, {});
        const controller = new AbortController();
        controller.abort();

        await expect(
            server.get("/notices", { signal: controller.signal }),
        ).rejects.toThrow();
        expect(captureError).not.toHaveBeenCalled();
    });

    test("서버 500은 HIGH로 보낸다", async () => {
        mock.onGet("/v1/notices").reply(500, {});

        await expect(server.get("/notices")).rejects.toThrow();
        expect(captureError).toHaveBeenCalledWith(
            "apis.instance",
            expect.anything(),
            expect.any(Object),
            expect.objectContaining({ "api.response.status": "500" }),
            "high",
        );
    });
});

describe("호출부로 돌아가는 오류의 토큰 마스킹 (SA-18)", () => {
    let mock: MockAdapter;
    const REDACTED = "Bearer [REDACTED]";

    const rejectionOf = async (promise: Promise<unknown>) => {
        try {
            await promise;
        } catch (e) {
            return e as AxiosError;
        }
        throw new Error("요청이 실패하지 않았다");
    };

    beforeEach(() => {
        mock = new MockAdapter(server);
        (captureError as jest.Mock).mockClear();
        useAuthStore.getState().login("access-token", "refresh-token", "uuid");
    });

    afterEach(() => {
        mock.reset();
        useAuthStore.getState().logout();
    });

    test("오프라인 오류에도 토큰이 남지 않는다", async () => {
        mock.onGet("/v1/notices").reply((config) => {
            throw new AxiosError(
                "Network Error",
                AxiosError.ERR_NETWORK,
                config as InternalAxiosRequestConfig,
            );
        });

        const error = await rejectionOf(server.get("/notices"));
        expect(error.config?.headers?.Authorization).toBe(REDACTED);
    });

    test("4xx 오류에도 토큰이 남지 않는다", async () => {
        mock.onGet("/v1/notices").reply(404, {});

        const error = await rejectionOf(server.get("/notices"));
        expect(error.config?.headers?.Authorization).toBe(REDACTED);
    });

    test("500을 Sentry로 보낼 때도 가린 헤더를 보낸다", async () => {
        mock.onGet("/v1/notices").reply(500, {});

        const error = await rejectionOf(server.get("/notices"));
        expect(error.config?.headers?.Authorization).toBe(REDACTED);
        const extras = (captureError as jest.Mock).mock.calls[0][2];
        expect(extras.request.headers.Authorization).toBe(REDACTED);
    });

    test("토큰 재발급까지 실패하면 리프레시 토큰도 가린다", async () => {
        mock.onGet("/v1/notices").reply(401, {});
        mock.onPost("/v1/auth/reissue").reply(401, {});

        const error = await rejectionOf(server.get("/notices"));
        expect(error.config?.url).toBe("/v1/auth/reissue");
        expect(error.config?.headers?.Authorization).toBe(REDACTED);
    });

    test("401 뒤 재발급에 성공하면 새 토큰으로 다시 요청한다 (재시도 전에 가리지 않는다)", async () => {
        mock.onGet("/v1/notices")
            .replyOnce(401, {})
            .onGet("/v1/notices")
            .replyOnce(200, { ok: true });
        mock.onPost("/v1/auth/reissue").reply(200, {
            uuid: "uuid",
            accessToken: "new-access-token",
            refreshToken: "new-refresh-token",
        });

        const response = await server.get("/notices");
        expect(response.data).toEqual({ ok: true });
        const retried = mock.history.get[mock.history.get.length - 1];
        expect(retried.headers?.Authorization).toBe("Bearer new-access-token");
    });
});
