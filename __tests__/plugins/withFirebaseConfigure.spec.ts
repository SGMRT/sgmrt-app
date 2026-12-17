// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addFirebaseConfigure } = require("../../plugins/withFirebaseConfigure")

/** Expo SDK 58 prebuild가 만드는 AppDelegate.swift의 필요한 부분 */
const APP_DELEGATE = `internal import Expo
import React

@main
class AppDelegate: ExpoAppDelegate {
  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    reactNativeFactory = factory

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
`

describe("withFirebaseConfigure", () => {
  it("super 호출 앞에 FirebaseApp.configure()와 import를 넣는다", () => {
    const out: string = addFirebaseConfigure(APP_DELEGATE)

    expect(out).toContain("internal import Expo\nimport FirebaseCore\n")
    expect(out.indexOf("FirebaseApp.configure()")).toBeLessThan(
      out.indexOf("return super.application(application, didFinishLaunchingWithOptions")
    )
  })

  it("두 번 돌려도 한 번만 들어간다", () => {
    const once: string = addFirebaseConfigure(APP_DELEGATE)
    const twice: string = addFirebaseConfigure(once)

    expect(twice).toBe(once)
    expect(twice.match(/FirebaseApp\.configure\(\)/g)).toHaveLength(1)
    expect(twice.match(/import FirebaseCore/g)).toHaveLength(1)
  })

  it("이미 import FirebaseCore가 있으면 다시 넣지 않는다", () => {
    const withImport = APP_DELEGATE.replace("import React", "import FirebaseCore\nimport React")
    const out: string = addFirebaseConfigure(withImport)

    expect(out.match(/import FirebaseCore/g)).toHaveLength(1)
  })

  it("기준 줄이 없으면 조용히 넘어가지 않고 멈춘다", () => {
    expect(() => addFirebaseConfigure("class AppDelegate {}")).toThrow(/super 호출을 찾지 못했다/)
  })
})
