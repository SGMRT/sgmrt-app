import server from "@/src/apis/instance";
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
