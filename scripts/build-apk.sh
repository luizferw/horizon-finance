#!/usr/bin/env bash
# Builds the installable release APK. Uses the JDK and Android SDK in ~/.local/share/allot-toolchain.
set -euo pipefail
T="$HOME/.local/share/allot-toolchain"
export JAVA_HOME="$T/jdk" ANDROID_HOME="$T/sdk" ANDROID_SDK_ROOT="$T/sdk" PATH="$T/jdk/bin:$PATH"
cd "$(dirname "$0")/.."
# Sync app.json (version, versionCode, icons) into the generated android/ project.
npx expo prebuild -p android --no-install >/dev/null
echo "sdk.dir=$T/sdk" > android/local.properties
# Test builds: one ABI, no R8 shrinking, Gradle build cache and a bigger heap. Incremental unless android/ was regenerated.
(cd android && ./gradlew :app:assembleRelease --build-cache \
  -PreactNativeArchitectures=arm64-v8a -Pandroid.enableMinifyInReleaseBuilds=false -Pandroid.enablePngCrunchInReleaseBuilds=false \
  "-Dorg.gradle.jvmargs=-Xmx6g -XX:MaxMetaspaceSize=1g" --console=plain -q)
echo "APK (debug-signed; publish with npm run publish:apk): $PWD/android/app/build/outputs/apk/release/app-release.apk"
