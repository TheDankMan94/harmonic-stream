#!/usr/bin/env bash
# One-time setup of what build.sh needs: a JDK and Google's Android SDK tools.
# You will be asked for your sudo password and to accept Google's SDK licenses.
set -euo pipefail
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
ZIP=commandlinetools-linux-16111833_latest.zip
SHA1=e025545c62a8e64c7559119566a569fb1dec5f60   # from dl.google.com/android/repository/repository2-3.xml

command -v javac >/dev/null || sudo apt install -y default-jdk-headless

if [ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]; then
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  echo "Downloading Android command-line tools (about 175 MB)…"
  curl -fL --progress-bar -o "$TMP/$ZIP" "https://dl.google.com/android/repository/$ZIP"
  echo "$SHA1  $TMP/$ZIP" | sha1sum -c -
  unzip -q "$TMP/$ZIP" -d "$TMP/unpacked"
  mkdir -p "$SDK/cmdline-tools"
  mv "$TMP/unpacked/cmdline-tools" "$SDK/cmdline-tools/latest"
fi

MANAGER="$SDK/cmdline-tools/latest/bin/sdkmanager"
"$MANAGER" --licenses
"$MANAGER" "platforms;android-35" "build-tools;35.0.0"
echo "Android SDK ready in $SDK"
