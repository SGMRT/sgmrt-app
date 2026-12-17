/**
 * 앱으로 들어온 링크를 화면 경로로 열기 전에 거른다.
 *
 * 카카오 로그인은 끝나면 kakao{앱키}://oauth?... 로 앱을 다시 연다. 이 링크는 카카오 SDK가
 * 처리하는데 라우터도 화면 경로로 열려고 해서, 로그인 뒤 Unmatched Route 화면이 잠깐 보였다.
 */
const KAKAO_CALLBACK = /^kakao[0-9a-z]+:\/\//i;

export function redirectSystemPath({
    path,
}: {
    path: string;
    initial: boolean;
}): string | null {
    try {
        // null 이면 라우터는 지금 화면에 그대로 있는다.
        if (KAKAO_CALLBACK.test(path)) return null;
        return path;
    } catch {
        // 여기서 던지면 앱이 죽는다.
        return "/";
    }
}
