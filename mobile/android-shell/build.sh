#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Library/Android/sdk}}"
BUILD_TOOLS_VERSION="${ANDROID_BUILD_TOOLS_VERSION:-35.0.0}"
PLATFORM_VERSION="${ANDROID_PLATFORM_VERSION:-35}"
BUILD_TOOLS="$SDK_ROOT/build-tools/$BUILD_TOOLS_VERSION"
ANDROID_JAR="$SDK_ROOT/platforms/android-$PLATFORM_VERSION/android.jar"
SOURCE_DIR="$SCRIPT_DIR/app/src/main/java/site/alcheme/lastignition/shell"
RESOURCE_DIR="$SCRIPT_DIR/app/src/main/res"
MANIFEST="$SCRIPT_DIR/AndroidManifest.xml"
OUTPUT_DIR="$SCRIPT_DIR/build"
LOCAL_DIR="$SCRIPT_DIR/.local"
OUTPUT_APK="$OUTPUT_DIR/last-ignition-shell-debug.apk"
KEYSTORE="$LOCAL_DIR/last-ignition-debug.keystore"
KEY_ALIAS="last-ignition-debug"
KEY_PASSWORD="lastignition"
WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/last-ignition-android.XXXXXX")"

cleanup() {
  rm -rf -- "$WORK_DIR"
}
trap cleanup EXIT

for tool in aapt2 d8 zipalign apksigner; do
  test -x "$BUILD_TOOLS/$tool" || {
    echo "missing_android_build_tool=$BUILD_TOOLS/$tool" >&2
    exit 1
  }
done
test -f "$ANDROID_JAR" || { echo "missing_android_platform=$ANDROID_JAR" >&2; exit 1; }
command -v javac >/dev/null 2>&1 || { echo "missing_javac" >&2; exit 1; }
command -v keytool >/dev/null 2>&1 || { echo "missing_keytool" >&2; exit 1; }
command -v zip >/dev/null 2>&1 || { echo "missing_zip" >&2; exit 1; }
command -v shasum >/dev/null 2>&1 || { echo "missing_shasum" >&2; exit 1; }

mkdir -p "$WORK_DIR/classes" "$WORK_DIR/dex" "$WORK_DIR/generated" "$OUTPUT_DIR" "$LOCAL_DIR"

"$BUILD_TOOLS/aapt2" compile --dir "$RESOURCE_DIR" -o "$WORK_DIR/resources.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$WORK_DIR/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$MANIFEST" \
  --java "$WORK_DIR/generated" \
  --min-sdk-version 26 \
  --target-sdk-version 35 \
  --version-code 3 \
  --version-name 0.3.0 \
  --auto-add-overlay \
  -R "$WORK_DIR/resources.zip"

javac \
  -encoding UTF-8 \
  --release 11 \
  -classpath "$ANDROID_JAR" \
  -d "$WORK_DIR/classes" \
  "$SOURCE_DIR/"*.java

"$BUILD_TOOLS/d8" \
  --release \
  --lib "$ANDROID_JAR" \
  --min-api 26 \
  --output "$WORK_DIR/dex" \
  "$WORK_DIR/classes/site/alcheme/lastignition/shell/"*.class

zip -q -j "$WORK_DIR/base.apk" "$WORK_DIR/dex/"classes*.dex
"$BUILD_TOOLS/zipalign" -f -p 4 "$WORK_DIR/base.apk" "$WORK_DIR/aligned.apk"

if ! test -f "$KEYSTORE"; then
  keytool -genkeypair \
    -keystore "$KEYSTORE" \
    -storepass "$KEY_PASSWORD" \
    -keypass "$KEY_PASSWORD" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 3650 \
    -dname "CN=Last Ignition Debug,O=Alcheme,C=US" \
    -noprompt >/dev/null
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASSWORD" \
  --key-pass "pass:$KEY_PASSWORD" \
  --out "$OUTPUT_APK" \
  "$WORK_DIR/aligned.apk"

"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$OUTPUT_APK"
echo "android_shell_apk=$OUTPUT_APK"
shasum -a 256 "$OUTPUT_APK"
