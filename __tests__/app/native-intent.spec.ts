import { redirectSystemPath } from "@/src/app/+native-intent"

describe("redirectSystemPath", () => {
  it("카카오 로그인 콜백은 화면으로 열지 않는다", () => {
    expect(
      redirectSystemPath({ path: "kakao0123abcd://oauth?code=x&state=y", initial: false })
    ).toBeNull()
    expect(redirectSystemPath({ path: "KAKAO0123ABCD://oauth", initial: true })).toBeNull()
  })

  it("앱 링크는 그대로 둔다", () => {
    expect(redirectSystemPath({ path: "/run/solo", initial: false })).toBe("/run/solo")
    expect(redirectSystemPath({ path: "ghostrunner://stats", initial: true })).toBe(
      "ghostrunner://stats"
    )
  })
})
