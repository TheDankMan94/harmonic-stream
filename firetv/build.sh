#!/usr/bin/env bash
# Builds dist/harmonic-stream-tv.apk with the plain Android SDK tools (no Gradle).
#   ./build.sh                       build
#   ./build.sh <stick-ip>:5555       build, install over ADB and launch
set -euo pipefail
cd "$(dirname "$0")"
ROOT=..
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
JAR="$(ls -d "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)"
[ -n "$BT" ] && [ -n "$JAR" ] || { echo "Android SDK build-tools/platform not found in $SDK" >&2; exit 1; }
command -v javac >/dev/null || { echo "javac not found (install a JDK)" >&2; exit 1; }

OUT=build
rm -rf "$OUT"
mkdir -p "$OUT/assets" "$OUT/classes" "$OUT/dex" "$OUT/res/drawable" dist cache

# hls.js: same version the desktop app locks, verified against package-lock.json.
HLS_VER=$(python3 -c 'import json;print(json.load(open("../package-lock.json"))["packages"]["node_modules/hls.js"]["version"])')
HLS_TGZ="cache/hls.js-$HLS_VER.tgz"
[ -f "$HLS_TGZ" ] || curl -fsSL -o "$HLS_TGZ" "https://registry.npmjs.org/hls.js/-/hls.js-$HLS_VER.tgz"
python3 - "$HLS_TGZ" "$OUT/assets/hls.min.js" <<'PY'
import base64, hashlib, json, sys, tarfile
lock = json.load(open("../package-lock.json"))["packages"]["node_modules/hls.js"]["integrity"]
algo, want = lock.split("-", 1)
data = open(sys.argv[1], "rb").read()
if base64.b64encode(hashlib.new(algo, data).digest()).decode() != want:
    sys.exit("hls.js download does not match package-lock.json")
with tarfile.open(sys.argv[1]) as tar:
    open(sys.argv[2], "wb").write(tar.extractfile("package/dist/hls.min.js").read())
PY

cp web/index.html web/tv.css web/tv.js "$ROOT/assets/stations-found.js" "$ROOT/assets/stations-seed.js" "$OUT/assets/"
# The iHeart list is generated, not committed (see ../.gitignore). Include it when present.
if [ -f "$ROOT/assets/stations-iheart.js" ]; then
  cp "$ROOT/assets/stations-iheart.js" "$OUT/assets/"
else
  echo "Note: assets/stations-iheart.js not found; building without the iHeart stations." >&2
  : > "$OUT/assets/stations-iheart.js"
fi
# The hand-verified stations live in renderer.js; reuse them rather than keeping a second copy.
{ echo 'window.HS_CURATED = ['; sed -n '/^  const CURATED = \[$/,/^  \];$/p' "$ROOT/renderer.js" | sed '1d;$d'; echo '];'; } > "$OUT/assets/curated.js"

cp -r res/. "$OUT/res/"
cp "$ROOT/assets/icon.png" "$OUT/res/drawable/icon.png"

"$BT/aapt2" compile --dir "$OUT/res" -o "$OUT/res.zip"
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A "$OUT/assets" -o "$OUT/base.apk" "$OUT/res.zip"
javac -nowarn --release 8 -classpath "$JAR" -d "$OUT/classes" $(find java -name '*.java')
"$BT/d8" --release --min-api 25 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -qj ../base.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

# A local signing key, kept so that later builds can update the installed app.
KEY="${HS_KEYSTORE:-$HOME/.android/harmonic-stream.keystore}"
if [ ! -f "$KEY" ]; then
  mkdir -p "$(dirname "$KEY")"
  keytool -genkeypair -keystore "$KEY" -alias hs -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass android -keypass android -dname "CN=Harmonic Stream" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:android --out dist/harmonic-stream-tv.apk "$OUT/aligned.apk"
echo "Built firetv/dist/harmonic-stream-tv.apk"

if [ -n "${1:-}" ]; then
  adb -s "$1" install -r dist/harmonic-stream-tv.apk
  adb -s "$1" shell am start -n com.thedankman.harmonicstream/.MainActivity
fi
