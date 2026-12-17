#!/bin/sh
# Installs Doyen Studio's latest release on macOS or Linux.
#   curl -fsSL https://doyen.onlinenow-eg.com/install.sh | sh
# It downloads the installer for this computer from the project's GitHub releases
# (https://github.com/omarbadran-dev/doyen-studio/releases) into a temporary folder and puts it in
# your home folder. It never uses sudo, except for the optional .deb: DOYEN_FORMAT=deb.
# The installers are not code-signed yet.
set -eu

REPO="omarbadran-dev/doyen-studio"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

os="$(uname -s)"
arch="$(uname -m)"

latest() { # $1 = the end of the file name
  curl -fsSL "https://api.github.com/repos/$REPO/releases?per_page=30" |
    grep -o "https://[^\"]*/releases/download/studio-v[^\"]*$1" | head -n 1
}

fetch() { # $1 = url, prints the local path
  file="$tmp/$(basename "$1")"
  echo "Downloading $(basename "$1")" >&2
  curl -fL --progress-bar -o "$file" "$1"
  echo "$file"
}

case "$os" in
  Darwin)
    url="$(latest '-macos\.dmg')"
    [ -n "$url" ] || { echo "No macOS release found yet: https://github.com/$REPO/releases" >&2; exit 1; }
    dmg="$(fetch "$url")"
    mnt="$tmp/mnt"
    mkdir -p "$mnt"
    hdiutil attach -nobrowse -readonly -mountpoint "$mnt" "$dmg" >/dev/null
    app="$(find "$mnt" -maxdepth 1 -name '*.app' | head -n 1)"
    [ -n "$app" ] || { hdiutil detach "$mnt" >/dev/null; echo "No app in the disk image" >&2; exit 1; }
    mkdir -p "$HOME/Applications"
    rm -rf "$HOME/Applications/$(basename "$app")"
    cp -R "$app" "$HOME/Applications/"
    hdiutil detach "$mnt" >/dev/null
    echo "Installed to ~/Applications/$(basename "$app")."
    echo "It is not signed yet: if macOS stops it, open System Settings > Privacy & Security and choose Open Anyway."
    open "$HOME/Applications/$(basename "$app")" || true
    ;;
  Linux)
    [ "$arch" = "x86_64" ] || { echo "Only x86_64 Linux is built so far (this is $arch)." >&2; exit 1; }
    if [ "${DOYEN_FORMAT:-appimage}" = "deb" ]; then
      url="$(latest '-linux-amd64\.deb')"
      [ -n "$url" ] || { echo "No .deb release found yet: https://github.com/$REPO/releases" >&2; exit 1; }
      deb="$(fetch "$url")"
      sudo apt install -y "$deb"
    else
      url="$(latest '-linux-x86_64\.AppImage')"
      [ -n "$url" ] || { echo "No AppImage release found yet: https://github.com/$REPO/releases" >&2; exit 1; }
      img="$(fetch "$url")"
      mkdir -p "$HOME/.local/bin"
      cp "$img" "$HOME/.local/bin/doyen-studio"
      chmod +x "$HOME/.local/bin/doyen-studio"
      echo "Installed to ~/.local/bin/doyen-studio (needs GTK 4 and WebKitGTK 6)."
      case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "Add ~/.local/bin to your PATH to run: doyen-studio" ;; esac
    fi
    ;;
  *)
    echo "This script is for macOS and Linux. On Windows, use install.ps1." >&2
    exit 1
    ;;
esac
