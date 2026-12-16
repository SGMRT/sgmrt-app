/**
 * AppDelegate.swift에 FirebaseApp.configure()를 넣는다.
 *
 * Expo SDK 58부터 iOS 27 SDK가 요구하는 UIScene 생명주기를 쓰면서
 * React Native 시작(factory.startReactNative)이 SceneDelegate로 옮겨졌다.
 * @react-native-firebase/app 26의 config plugin은 그 줄을 기준으로
 * configure()를 끼워 넣는데, 기준이 사라져 "Unable to determine correct
 * Firebase insertion point"라고 경고만 하고 건너뛴다. 그러면 Auth·Crashlytics가
 * 앱 시작 때 초기화되지 않는다.
 *
 * 여기서는 didFinishLaunchingWithOptions의 super 호출 바로 앞에 넣는다.
 * RN은 그 뒤 SceneDelegate에서 시작하므로 JS가 Firebase를 부르기 전에 초기화된다.
 * 이미 configure()가 있으면(RNFB 플러그인이 넣었거나 템플릿이 바뀐 경우) 아무것도 하지 않는다.
 */
const { withAppDelegate } = require("expo/config-plugins");

const CONFIGURE = "FirebaseApp.configure()";
const SUPER_LAUNCH =
    /return super\.application\(application, didFinishLaunchingWithOptions: launchOptions\)/;

function addFirebaseConfigure(contents) {
    if (contents.includes(CONFIGURE)) return contents;
    if (!SUPER_LAUNCH.test(contents)) {
        throw new Error(
            "[withFirebaseConfigure] AppDelegate.swift에서 didFinishLaunchingWithOptions의 super 호출을 찾지 못했다. Expo 템플릿이 바뀌었는지 확인해야 한다."
        );
    }
    if (!/^\s*import\s+FirebaseCore\s*$/m.test(contents)) {
        contents = contents.replace(
            /^(internal\s+)?import\s+Expo\s*$/m,
            (line) => `${line}\nimport FirebaseCore`
        );
    }
    return contents.replace(
        SUPER_LAUNCH,
        (line) =>
            `// firebase-configure (withFirebaseConfigure)\n    ${CONFIGURE}\n\n    ${line}`
    );
}

module.exports = function withFirebaseConfigure(config) {
    return withAppDelegate(config, (cfg) => {
        if (cfg.modResults.language !== "swift") {
            throw new Error("[withFirebaseConfigure] Swift AppDelegate만 지원한다.");
        }
        cfg.modResults.contents = addFirebaseConfigure(cfg.modResults.contents);
        return cfg;
    });
};

module.exports.addFirebaseConfigure = addFirebaseConfigure;
