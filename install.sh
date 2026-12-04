#!/bin/sh
# Office for Herdr: install, update or remove it (macOS and Linux).
#
#   sh install.sh               install or update
#   sh install.sh --uninstall   remove it
#   sh install.sh --version     print the version this script installs
#
# Without the files beside it (the one-line install from the README), it downloads its own release
# from GitHub. It writes inside <Herdr folder>/mods/<name>, plus a temporary folder next to the Herdr
# folder during a first install (removed after); no settings, keys or layouts are touched.
#
# Environment:
#   HERDR_APP_HOME   Herdr's folder (default: $XDG_CONFIG_HOME/herdr-app, else ~/.config/herdr-app)
#   OFFICE_NAME      folder name to use, when "Office" is taken by a different mod
#   OFFICE_REF       the release tag or branch to download (default: this script's version)
#   OFFICE_URL       use this .tar.gz instead (a mirror, or a file on disk); it must hold mods/Office/
#
# Exit codes: 0 done, 1 failed (an installed version is only replaced once the new files are all
# copied), 2 bad option.
set -eu

VERSION=1.3.0
REPO=ibrahimawadhamid/herdr-office
MARK="Office for Herdr"

say() { printf '%s\n' "$*"; }
fail() { say "office: $*" >&2; exit 1; }

uninstall=false
for arg in "$@"; do
  case $arg in
    --uninstall) uninstall=true ;;
    --version) say "$VERSION"; exit 0 ;;
    -h | --help) sed -n '2,19p' "$0" 2>/dev/null | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) say "office: unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

app=${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}
name=${OFFICE_NAME:-Office}
case $name in
  "" | .* | " "* | *" " | *[!A-Za-z0-9\ _.-]*) fail "OFFICE_NAME must be a plain folder name (letters, digits, space, dot, dash, underscore)" ;;
esac
dest="$app/mods/$name"
[ -d "$app" ] || fail "no Herdr app folder at $app. Open Herdr once first, or set HERDR_APP_HOME."

# A folder is ours when its main.js starts with the marker (a mod that merely mentions it is not).
ours() { [ -f "$1/main.js" ] && head -n 1 "$1/main.js" | grep -q "$MARK"; }

if [ "$uninstall" = true ]; then
  [ -d "$dest" ] || fail "Office isn't installed at $dest"
  if [ ! -f "$dest/main.js" ]; then fail "Office isn't installed at $dest (no main.js there); leaving it alone"; fi
  if ! ours "$dest"; then fail "$dest holds a different mod; leaving it alone"; fi
  rm -f "$dest"/sprites/*.svg
  rmdir "$dest/sprites" 2>/dev/null || true
  rm -f "$dest"/*.js "$dest/mod.json" "$dest/jsconfig.json" "$dest"/*.d.ts "$dest/.probe" "$dest/.fields.json"
  if rmdir "$dest" 2>/dev/null; then say "Removed $dest."
  else say "Removed Office from $dest; other files there were kept."; fi
  say "Tabs that showed it now show an empty pane: close them like any tab."
  exit 0
fi

# Where the files come from: beside this script, else a download of this version's release.
# Only a real install.sh file uses the files beside it; when piped, $0 is the shell, and a folder that
# happens to hold an old copy must not be installed by mistake.
src=""
case $0 in
  *install.sh) if [ -f "$0" ] && here=$(cd "$(dirname "$0")" 2>/dev/null && pwd); then src="$here/mods/Office"; fi ;;
esac
# ...and only if it is ours: its main.js starts with the marker.
if [ -n "$src" ] && ! { [ -f "$src/main.js" ] && head -n 1 "$src/main.js" | grep -q "$MARK"; }; then src=""; fi

tmp=""; stage=""
cleanup() {
  [ -n "$tmp" ] && rm -rf "$tmp"
  [ -n "$stage" ] && [ -d "$stage" ] && rm -rf "$stage"
  [ -d "${dest:-/nonexistent}" ] && rm -f "$dest"/*.of-new "$dest"/sprites/*.of-new 2>/dev/null
  return 0
}
# An interrupt ends the run as a failure; the EXIT trap then cleans up. Never carry on after one.
trap cleanup EXIT
trap 'exit 1' INT TERM

if [ -z "$src" ] || [ ! -f "$src/main.js" ]; then
  command -v tar >/dev/null 2>&1 || fail "needs tar to unpack Office"
  ref=${OFFICE_REF:-v$VERSION}
  url=${OFFICE_URL:-https://github.com/$REPO/archive/$ref.tar.gz}
  tmp=$(mktemp -d)
  if [ -f "$url" ]; then
    say "Using $url"
    cp "$url" "$tmp/office.tar.gz" || fail "couldn't read $url"
  else
    command -v curl >/dev/null 2>&1 || fail "needs curl to download Office"
    say "Downloading Office ($ref)..."
    curl -fsSL "$url" -o "$tmp/office.tar.gz" || fail "couldn't download $url"
  fi
  mkdir "$tmp/x"
  tar -xzf "$tmp/office.tar.gz" -C "$tmp/x" || fail "the download isn't a valid archive"
  src=$(find "$tmp/x" -type f -path "*/mods/Office/main.js" | head -n 1)
  [ -n "$src" ] || fail "the download has no mods/Office/main.js"
  src=$(dirname "$src")
fi
if [ ! -f "$src/main.js" ] || [ ! -f "$src/mod.json" ] || [ ! -d "$src/sprites" ]; then fail "mods/Office/ is incomplete"; fi

# The palette entries name the mod by its folder: follow a different folder name.
modjson() { if [ "$name" = Office ]; then cat "$src/mod.json"; else sed "s/\"mod\": \"Office\"/\"mod\": \"$name\"/g; s/\"name\": \"Office\" }/\"name\": \"$name\" }/g" "$src/mod.json"; fi; }

if [ -e "$dest" ] && { [ ! -d "$dest" ] || { [ -f "$dest/main.js" ] && ! ours "$dest"; }; }; then
  fail "\"$name\" is already a different mod in $app/mods. Install under another name:
  OFFICE_NAME=\"Office 2\" sh install.sh"
elif [ -f "$dest/main.js" ]; then
  say "Updating Office in $dest"
  # Each file goes to a temporary name, then moves into place: Herdr reloads the mod as files change
  # and never sees a half-written one. main.js goes last, so it reloads with everything else in place.
  mkdir -p "$dest/sprites"
  for f in "$src/sprites/"*.svg; do cp "$f" "$dest/sprites/$(basename "$f").of-new" || fail "couldn't copy $(basename "$f")"; done
  for f in "$src/"*.js; do cp "$f" "$dest/$(basename "$f").of-new" || fail "couldn't copy $(basename "$f")"; done
  modjson > "$dest/mod.json.of-new" || fail "couldn't write mod.json"
  for f in "$dest/sprites/"*.svg.of-new; do mv -f "$f" "${f%.of-new}"; done
  mv -f "$dest/mod.json.of-new" "$dest/mod.json"
  for f in "$dest/"*.js.of-new; do case $f in */main.js.of-new) ;; *) mv -f "$f" "${f%.of-new}" ;; esac; done
  mv -f "$dest/main.js.of-new" "$dest/main.js"
  # sprites and modules a newer version no longer ships
  if [ -f "$src/main.js" ]; then
    for f in "$dest/sprites/"*.svg "$dest/"*.js; do [ -e "$src/${f#"$dest"/}" ] || rm -f "$f"; done
  fi
else
  say "Installing Office into $dest"
  # A first install is built beside the app folder and moved in with one rename, so Herdr never sees
  # the folder without its mod.json (which says: dock nowhere by itself).
  stage="$(dirname "$app")/.office-install.$$"
  mkdir -p "$stage/sprites"
  cp "$src/sprites/"*.svg "$stage/sprites/" || fail "couldn't copy the sprites"
  cp "$src/"*.js "$stage/" || fail "couldn't copy the mod"
  modjson > "$stage/mod.json" || fail "couldn't write mod.json"
  mkdir -p "$app/mods"
  if [ -d "$dest" ]; then rmdir "$dest" 2>/dev/null || fail "$dest exists and is not empty"; fi
  mv "$stage" "$dest" || fail "couldn't move the mod into $app/mods"
  stage=""
fi

checker=$(command -v herdr-app 2>/dev/null || true)
if [ -z "$checker" ] && [ -x "$HOME/.local/bin/herdr-app" ]; then checker="$HOME/.local/bin/herdr-app"; fi
if [ -n "$checker" ]; then
  if HERDR_APP_HOME="$app" "$checker" check "$dest" >/dev/null 2>&1; then say "Checked: it loads."
  else say "Warning: herdr-app check didn't pass. Run: herdr-app check \"$dest\""; fi
fi

say ""
say "Done. Office $VERSION is installed. To use it:"
say "  * In Herdr's command palette: \"Office: open for this space\""
say "  * Or from a terminal of a space:  herdr-app do tab.new '{\"name\":\"Office\",\"mod\":\"$name\"}'"
say "  * Or over the window, once:       herdr-app do mod.open '{\"name\":\"$name\"}'"
