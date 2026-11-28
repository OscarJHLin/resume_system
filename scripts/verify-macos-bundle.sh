#!/bin/bash
set -euo pipefail

if [ "${1:-}" = --build ]; then
  shift
  # The release workflow uses the default target and profile. Fail closed if
  # action arguments change until their output paths are handled here.
  if [ "$#" -ne 1 ] || [ "$1" != build ] || [ -n "${CARGO_TARGET_DIR:-}" ]; then
    echo "Unsupported Tauri build arguments or CARGO_TARGET_DIR" >&2
    exit 2
  fi
  npm run tauri -- "$@"
  apps=(src-tauri/target/release/bundle/macos/*.app)
  dmgs=(src-tauri/target/release/bundle/dmg/*.dmg)
  if [ "${#apps[@]}" -ne 1 ] || [ "${#dmgs[@]}" -ne 1 ]; then
    echo "Expected exactly one macOS app and DMG" >&2
    exit 1
  fi
  set -- "${apps[0]}" "${dmgs[0]}"
fi

if [ "$#" -ne 2 ]; then
  echo "Usage: $0 path/to/app.app path/to/installer.dmg | --build build" >&2
  exit 2
fi

app=$1
dmg=$2
test -d "$app"
test -f "$dmg"
test -f "$app/Contents/_CodeSignature/CodeResources"
codesign --verify --deep --strict --verbose=2 "$app"

mountpoint=$(mktemp -d "${TMPDIR:-/tmp}/pinlu-dmg.XXXXXX")
mounted=false
cleanup() {
  if [ "$mounted" = true ]; then
    hdiutil detach "$mountpoint"
  fi
  rmdir "$mountpoint"
}
trap cleanup EXIT
hdiutil attach "$dmg" -readonly -nobrowse -mountpoint "$mountpoint"
mounted=true
apps=("$mountpoint"/*.app)
if [ "${#apps[@]}" -ne 1 ] || [ ! -d "${apps[0]}" ]; then
  echo "Expected exactly one app in $dmg" >&2
  exit 1
fi
test -f "${apps[0]}/Contents/_CodeSignature/CodeResources"
codesign --verify --deep --strict --verbose=2 "${apps[0]}"
