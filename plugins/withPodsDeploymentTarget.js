const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

/**
 * Xcode 27 rejects iOS deployment targets below 15.0 as a hard error:
 *   "The iOS Simulator deployment target 'IPHONEOS_DEPLOYMENT_TARGET' is set to
 *    12.0, but the range of supported deployment target versions is 15.0 to 27.2.x"
 * Several pods (mostly their resource-bundle targets: Firebase*, Sentry,
 * SDWebImage, GoogleUtilities, PromisesObjC, ...) still declare 9.0–13.4.
 *
 * The app itself already requires 15.1 (Podfile.properties.json
 * `ios.deploymentTarget`), so raising any pod target below that to the app's
 * target changes nothing at runtime. Targets already at or above it are left alone.
 *
 * Injected into the Podfile `post_install` step because the Pods project only
 * exists after `pod install`.
 */
const PODFILE_MARKER = "pods-deployment-target (withPodsDeploymentTarget)";

const POST_INSTALL_SNIPPET = `
    # ${PODFILE_MARKER}: raise pod targets below the app's minimum iOS (Xcode 27 rejects < 15.0)
    app_min_ios = podfile_properties['ios.deploymentTarget'] || '15.1'
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current && Gem::Version.new(current) < Gem::Version.new(app_min_ios)
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = app_min_ios
        end
      end
    end
`;

module.exports = function withPodsDeploymentTarget(config) {
  return withDangerousMod(config, [
    "ios",
    (config) => {
      const podfilePath = path.join(
        config.modRequest.platformProjectRoot,
        "Podfile"
      );
      let contents = fs.readFileSync(podfilePath, "utf8");

      if (contents.includes(PODFILE_MARKER)) {
        return config;
      }

      const anchor = "post_install do |installer|";
      if (!contents.includes(anchor)) {
        throw new Error(
          "[withPodsDeploymentTarget] Could not find `post_install do |installer|` in the Podfile."
        );
      }

      contents = contents.replace(anchor, anchor + POST_INSTALL_SNIPPET);
      fs.writeFileSync(podfilePath, contents);
      return config;
    },
  ]);
};
