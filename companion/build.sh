#!/bin/sh
# Needs the Android SDK (platform 34, build tools, r8). Set APK_BUILD to a script taking: <project dir> <out.apk>
D=$(dirname "$(readlink -f "$0")"); [ -n "$APK_BUILD" ] || { echo "set APK_BUILD"; exit 2; }
exec "$APK_BUILD" "$D" "${1:-$D/../signals-companion.apk}"
