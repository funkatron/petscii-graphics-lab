#!/bin/bash
# Lets a test build of PETSCII Graphics Lab open on this Mac.
#
# Test builds are not signed with an Apple developer certificate, so macOS refuses to open them. This script
# changes that one app only: it clears the "downloaded from the internet" mark and signs the app for this Mac.
# It does not need your password and does not change any system setting.
#
# Only use it on a copy that came straight from the makers of PETSCII Graphics Lab.
#
#   1. Drag PETSCII Graphics Lab into your Applications folder.
#   2. Open Terminal and run:  bash ~/Downloads/open-petscii-graphics-lab.sh
#
# If the app is somewhere else, put its path after the command. Add --no-open to prepare it without starting it.

APP_NAME='PETSCII Graphics Lab.app'
APP_ID='com.funkatron.petsciigraphicslab'

stop() {
  printf '\n%s\n' "$@" >&2
  exit 1
}

start_app() {
  [ "$open_app" = yes ] || { echo "Ready. The app was not started."; exit 0; }
  echo "Opening $APP_NAME"
  open "$app" || stop "macOS did not open the app. Restart the Mac and run this script again."
  exit 0
}

[ "$(uname)" = Darwin ] || stop "This script is for a Mac."

open_app=yes
app=''
for argument in "$@"; do
  case "$argument" in
    --no-open) open_app=no ;;
    *) app="${argument%/}" ;;
  esac
done

if [ -z "$app" ]; then
  for folder in /Applications "$HOME/Applications" "$HOME/Downloads" "$HOME/Desktop"; do
    if [ -d "$folder/$APP_NAME" ]; then
      app="$folder/$APP_NAME"
      break
    fi
  done
fi
[ -n "$app" ] || stop "PETSCII Graphics Lab was not found." "Drag it into your Applications folder, then run this script again."
[ -d "$app" ] || stop "There is no app at: $app"

found_id=$(plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist" 2>/dev/null)
[ "$found_id" = "$APP_ID" ] || stop "This is not PETSCII Graphics Lab, so nothing was changed: $app"
echo "Found $app"

# A signed and notarized release needs no help.
if spctl --assess --type execute "$app" 2>/dev/null; then
  echo "macOS already accepts this copy."
  start_app
fi

case "$app" in
  /Volumes/*) [ -w "$app" ] || stop "The app is still on the disk image." "Drag it into your Applications folder, then run this script again." ;;
esac
if pgrep -f "$app/Contents/MacOS/" >/dev/null; then
  stop "PETSCII Graphics Lab is running. Quit it, then run this script again."
fi

not_allowed=(
  "macOS did not let Terminal change the app."
  "Open System Settings, Privacy & Security, App Management, and turn on Terminal."
  "Then run this script again."
)

echo "Clearing the download mark"
xattr -cr "$app" 2>/dev/null
if xattr -lr "$app" 2>/dev/null | grep -q 'com.apple.quarantine'; then stop "${not_allowed[@]}"; fi

echo "Signing the app for this Mac"
signing=$(codesign --force --deep --sign - "$app" 2>&1) || stop "$signing" "${not_allowed[@]}"
codesign --verify --deep --strict "$app" || stop "The signature is not valid. Download the app again, then run this script again."

start_app
