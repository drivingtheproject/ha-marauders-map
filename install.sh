#!/usr/bin/env bash
# Marauder's Map installer / updater for Home Assistant.
# Run from the "Terminal & SSH" add-on:
#   curl -fsSL https://raw.githubusercontent.com/drivingtheproject/ha-marauders-map/main/install.sh | bash
# Safe to run again: it refreshes the images and helpers, and never rewrites
# configuration.yaml if it already loads packages.
set -eu

REPO="${MARAUDER_REPO:-drivingtheproject/ha-marauders-map}"
BRANCH="${MARAUDER_BRANCH:-main}"
STAMP="$(date +%Y%m%d-%H%M%S)"

say()  { printf '%s\n' "$*"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
die()  { printf '\033[31mError:\033[0m %s\n' "$*" >&2; exit 1; }

# ── find the Home Assistant config folder ───────────────────────────────────
if [ -n "${HA_CONFIG:-}" ]; then CONFIG="$HA_CONFIG"
elif [ -f /config/configuration.yaml ]; then CONFIG=/config
elif [ -f /homeassistant/configuration.yaml ]; then CONFIG=/homeassistant
else die "can't find configuration.yaml in /config or /homeassistant. Set HA_CONFIG=/path and run again."
fi
[ -f "$CONFIG/configuration.yaml" ] || die "no configuration.yaml in $CONFIG"

say ""
say "Marauder's Map → $CONFIG"

# ── download the repo ───────────────────────────────────────────────────────
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if [ -n "${MARAUDER_TARBALL:-}" ]; then tar -xzf "$MARAUDER_TARBALL" -C "$TMP"   # local testing
else
  curl -fsSL "https://github.com/$REPO/archive/refs/heads/$BRANCH.tar.gz" | tar -xz -C "$TMP" \
    || die "download failed from github.com/$REPO"
fi
SRC="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
[ -d "$SRC/www/marauder" ] || die "download looks incomplete (no www/marauder)"
ok "downloaded $REPO@$BRANCH"

# ── 1. images → www/marauder ────────────────────────────────────────────────
WWW_NEW=0
[ -d "$CONFIG/www" ] || WWW_NEW=1
mkdir -p "$CONFIG/www/marauder"
cp -f "$SRC"/www/marauder/* "$CONFIG/www/marauder/"
# card YAML next to the images, so the browser can open it at /local/marauder/card.yaml
cp -f "$SRC/marauders-map-card.yaml" "$CONFIG/www/marauder/card.yaml"
ok "images copied to www/marauder ($(ls "$SRC/www/marauder" | wc -l | tr -d ' ') files)"

# ── 1b. standalone app → www/marauder-app (your config.js is never overwritten) ──
if [ -d "$SRC/www/marauder-app" ]; then
  APP="$CONFIG/www/marauder-app"
  mkdir -p "$APP"
  ( cd "$SRC/www/marauder-app" && find . -type f ! -name config.js ) | while read -r f; do
    mkdir -p "$APP/$(dirname "$f")"
    cp -f "$SRC/www/marauder-app/$f" "$APP/$f"
  done
  if [ -f "$APP/config.js" ]; then
    ok "app updated in www/marauder-app (your config.js was kept)"
    cmp -s "$APP/config.js" "$APP/config.example.js" || \
      say "      new settings, if any, are in config.example.js"
  else
    cp "$APP/config.example.js" "$APP/config.js"
    ok "app installed in www/marauder-app (settings: www/marauder-app/config.js)"
  fi
fi

# ── 2. helpers → packages/marauder_map.yaml ─────────────────────────────────
mkdir -p "$CONFIG/packages"
PKG="$CONFIG/packages/marauder_map.yaml"
if [ -f "$PKG" ] && ! cmp -s "$SRC/packages/marauder_map.yaml" "$PKG"; then
  cp "$PKG" "$PKG.bak-$STAMP"
  warn "your old packages/marauder_map.yaml was saved as marauder_map.yaml.bak-$STAMP"
  warn "re-apply any entity IDs you changed in it (search for replace_me)"
fi
cp -f "$SRC/packages/marauder_map.yaml" "$PKG"
ok "helpers copied to packages/marauder_map.yaml"

# ── 3. make sure configuration.yaml loads packages ──────────────────────────
CFG="$CONFIG/configuration.yaml"
if grep -Eq '^[[:space:]]+packages:' "$CFG"; then
  if grep -Eq '^[[:space:]]+packages:[[:space:]]*!include_dir_(named|merge_named)[[:space:]]+packages[[:space:]]*$' "$CFG"; then
    ok "configuration.yaml already loads packages/"
  else
    warn "configuration.yaml has a packages: line that doesn't point at the packages/ folder:"
    grep -En '^[[:space:]]+packages:' "$CFG" | sed 's/^/      /'
    warn "left it alone. Make sure packages/marauder_map.yaml gets loaded."
  fi
elif grep -Eq '^homeassistant:[[:space:]]*!' "$CFG"; then
  warn "your homeassistant: section is an !include, so it was left alone. Add this inside it:"
  say  "      packages: !include_dir_named packages"
else
  cp "$CFG" "$CFG.bak-$STAMP"
  if grep -Eq '^homeassistant:[[:space:]]*(#.*)?$' "$CFG"; then
    # add the line just under homeassistant:, matching the indent of the block's first child
    INDENT="$(awk '
      found && /^[[:space:]]+[^[:space:]#]/ { match($0, /^[[:space:]]+/); print substr($0, 1, RLENGTH); exit }
      found && /^[^[:space:]#]/ { exit }
      /^homeassistant:[[:space:]]*(#.*)?$/ { found = 1 }' "$CFG")"
    [ -n "$INDENT" ] || INDENT="  "
    awk -v line="${INDENT}packages: !include_dir_named packages" '
      { print }
      !done && /^homeassistant:[[:space:]]*(#.*)?$/ { print line; done = 1 }' "$CFG" > "$TMP/cfg"
    cat "$TMP/cfg" > "$CFG"
  else
    # no homeassistant: section yet; add one at the end
    [ -z "$(tail -c 1 "$CFG")" ] || printf '\n' >> "$CFG"
    printf '\nhomeassistant:\n  packages: !include_dir_named packages\n' >> "$CFG"
  fi
  ok "added 'packages: !include_dir_named packages' to configuration.yaml"
  ok "backup saved as configuration.yaml.bak-$STAMP"
fi

# ── what's left ─────────────────────────────────────────────────────────────
say ""
say "Done. Two steps left:"
say ""
say "  1. Restart Home Assistant: Settings → System → Restart"
say "     (or here:  ha core check && ha core restart)"
[ "$WWW_NEW" = 1 ] && say "     The www folder is new, so the restart is needed before images show."
say ""
say "  2. Add the card (first install only):"
say "     Open  http://<your-ha>:8123/local/marauder/card.yaml  and copy it all,"
say "     then Dashboard → ✏️ Edit → Add card → Manual → paste → Save."
say "     Use a Panel view so the map fills the frame."
say ""
say "  Standalone app (no dashboard needed, made for the frame):"
say "     http://<your-ha>:8123/local/marauder-app/index.html"
say "     Sign in once on the frame. Settings: www/marauder-app/config.js"
say "     Demo without HA: add ?mock to the address."
say ""
say "  Updating later: run the same command again. Your card stays as it is;"
say "  paste card.yaml again only if you want the newest card layout."
say ""
