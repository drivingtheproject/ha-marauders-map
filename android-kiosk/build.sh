#!/usr/bin/env bash
# Builds build/ProfessorHome.apk with the plain Android build tools (no Gradle, no Android Studio).
#
#   ./build.sh
#
# Finds the tools in $ANDROID_HOME (newest build-tools + platform), or the Ubuntu packages:
#   sudo apt install android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange
# COMPILE_JAR can point at a newer android.jar for javac (the Ubuntu one is API 23; the app uses API 26 calls), e.g.
#   curl -o /tmp/android-all-27.jar https://repo1.maven.org/maven2/org/robolectric/android-all/8.1.0-robolectric-4611349/android-all-8.1.0-robolectric-4611349.jar
#   COMPILE_JAR=/tmp/android-all-27.jar ./build.sh
#
# Signing: KEYSTORE (default keystore/kiosk.keystore, never committed). If it doesn't exist a new key is made.
# Android only installs an update over the old app when the key is the same, so keep that file.
set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml)
grep -q "VERSION = \"$VERSION\"" src/com/professorhome/kiosk/BuildInfo.java || { echo "BuildInfo.VERSION != versionName $VERSION"; exit 1; }

# ---- tools
if [ -n "${ANDROID_HOME:-}" ] && [ -d "$ANDROID_HOME/build-tools" ]; then
  BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
  PLATFORM_JAR=$(ls -d "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)
  AAPT="$BT/aapt"; ZIPALIGN="$BT/zipalign"; APKSIGNER="$BT/apksigner"
  if [ -x "$BT/d8" ]; then DEX=d8; D8="$BT/d8"; else DEX=dx; DX="$BT/dx"; fi
else
  PLATFORM_JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
  AAPT=aapt; ZIPALIGN=zipalign; APKSIGNER=apksigner; DEX=dx; DX=dalvik-exchange
fi
COMPILE_JAR=${COMPILE_JAR:-$PLATFORM_JAR}
echo "aapt: $AAPT  dex: $DEX  platform: $PLATFORM_JAR  javac against: $COMPILE_JAR"

OUT=build
TMP=$OUT/tmp
rm -rf "$TMP"; mkdir -p "$TMP/gen" "$TMP/classes" "$TMP/dex"

# ---- resources + manifest
"$AAPT" package -f -m -J "$TMP/gen" -M AndroidManifest.xml -S res -A assets -I "$PLATFORM_JAR" -F "$TMP/app.unsigned.apk"

# ---- java -> class -> dex
find src "$TMP/gen" -name '*.java' > "$TMP/sources.txt"
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath "$COMPILE_JAR" -d "$TMP/classes" @"$TMP/sources.txt"
if [ "$DEX" = d8 ]; then
  "$D8" --release --min-api 26 --lib "$PLATFORM_JAR" --output "$TMP/dex" $(find "$TMP/classes" -name '*.class')
else
  "$DX" --dex --min-sdk-version=26 --output="$TMP/dex/classes.dex" "$TMP/classes"
fi
(cd "$TMP/dex" && zip -q ../app.unsigned.apk classes.dex)

# ---- align + sign
KEYSTORE=${KEYSTORE:-keystore/kiosk.keystore}
KS_PASS=${KS_PASS:-professorhome}
if [ ! -f "$KEYSTORE" ]; then
  echo "No key at $KEYSTORE: making a new one"
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias kiosk \
    -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=ProfessorHome Kiosk" >/dev/null
fi
"$ZIPALIGN" -f -p 4 "$TMP/app.unsigned.apk" "$TMP/app.aligned.apk"
"$APKSIGNER" sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --ks-key-alias kiosk --out "$OUT/ProfessorHome.apk" "$TMP/app.aligned.apk"
"$APKSIGNER" verify "$OUT/ProfessorHome.apk"
rm -rf "$TMP" "$OUT/ProfessorHome.apk.idsig"
# version.json next to the APK: installed kiosks read it from GitHub (main) to update themselves
CODE=$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml)
SHA=$(sha256sum "$OUT/ProfessorHome.apk" | cut -d' ' -f1)
printf '{"versionCode": %s, "versionName": "%s", "apk": "ProfessorHome.apk", "sha256": "%s"}\n' "$CODE" "$VERSION" "$SHA" > "$OUT/version.json"
echo "Built $OUT/ProfessorHome.apk (v$VERSION, $(du -k "$OUT/ProfessorHome.apk" | cut -f1) KB)"
