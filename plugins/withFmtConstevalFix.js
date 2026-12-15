const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

/**
 * fmt 11.0.2 (pinned by React Native 0.79 via RCT-Folly) enables C++20 `consteval`
 * whenever the compiler defines `__cpp_consteval`. Its compile-time format-string
 * checks trip up the stricter constant evaluator in Apple Clang 21 (Xcode 26+),
 * producing:
 *   "call to consteval function ... is not a constant expression"
 * in fmt/format-inl.h while compiling the `fmt` pod.
 *
 * The usual workaround — passing `-DFMT_USE_CONSTEVAL=0` via
 * GCC_PREPROCESSOR_DEFINITIONS — does NOT work here: fmt/base.h redefines
 * FMT_USE_CONSTEVAL unconditionally (no `#ifndef` guard), clobbering the flag back
 * to 1. The only reliable fix is to patch the header so the Apple-clang branch
 * (which already forces consteval off for "broken" clang) matches every Apple
 * clang, not just those below build version 14000029.
 *
 * This runs in the Podfile `post_install` step (injected below) because the fmt
 * sources only exist after `pod install`.
 */
const PODFILE_MARKER = "fmt-consteval-fix (withFmtConstevalFix)";

const POST_INSTALL_SNIPPET = `
    # ${PODFILE_MARKER}: disable fmt consteval for Apple clang (Xcode 26 / clang 21)
    fmt_base_h = File.join(installer.sandbox.root.to_s, 'fmt', 'include', 'fmt', 'base.h')
    if File.exist?(fmt_base_h)
      original = File.read(fmt_base_h)
      patched = original.sub(
        '#elif defined(__apple_build_version__) && __apple_build_version__ < 14000029L',
        '#elif defined(__apple_build_version__) // ${PODFILE_MARKER}'
      )
      if patched != original
        File.write(fmt_base_h, patched)
        Pod::UI.puts '[${PODFILE_MARKER}] patched fmt/base.h to disable consteval'
      end
    end
`;

module.exports = function withFmtConstevalFix(config) {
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
          "[withFmtConstevalFix] Could not find `post_install do |installer|` in the Podfile."
        );
      }

      contents = contents.replace(anchor, anchor + POST_INSTALL_SNIPPET);
      fs.writeFileSync(podfilePath, contents);
      return config;
    },
  ]);
};
