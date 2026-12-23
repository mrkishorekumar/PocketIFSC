#!/usr/bin/env bash
# Installs the release APK on a running emulator/device, launches it with networking off and fails if
# JS or the Android runtime logs a fatal error. Build first with:
#   npx expo run:android --variant release   (or ./gradlew assembleRelease in android/)
set -euo pipefail

PKG=com.rigial.pocketifsc
APK=${1:-android/app/build/outputs/apk/release/app-release.apk}
ADB=${ADB:-"${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"}
WAIT=${WAIT:-15}

[ -f "$APK" ] || { echo "APK not found: $APK" >&2; exit 2; }
"$ADB" get-state >/dev/null

"$ADB" install -r "$APK" >/dev/null
"$ADB" shell cmd connectivity airplane-mode enable >/dev/null 2>&1 || true
"$ADB" shell am force-stop "$PKG"
"$ADB" shell pm clear "$PKG" >/dev/null
"$ADB" logcat -c
"$ADB" shell am start -W -n "$PKG/.MainActivity" >/dev/null
sleep "$WAIT"

LOG=$("$ADB" logcat -d -s ReactNativeJS:E AndroidRuntime:E)
PID=$("$ADB" shell pidof "$PKG" | tr -d '\r' || true)
"$ADB" shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true

if echo "$LOG" | grep -qE "E (ReactNativeJS|AndroidRuntime)"; then
  echo "$LOG" | grep -E "E (ReactNativeJS|AndroidRuntime)" | head -20 >&2
  echo "FAIL: errors logged on launch" >&2
  exit 1
fi
if [ -z "$PID" ]; then
  echo "FAIL: $PKG is not running after ${WAIT}s" >&2
  exit 1
fi
echo "OK: $PKG running (pid $PID) with no JS/runtime errors after ${WAIT}s in airplane mode"
