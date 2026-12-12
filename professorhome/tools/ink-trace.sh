#!/usr/bin/env bash
# Makes the two pictures the map's ink draw-in needs from a painted plan:
#   <name>-ink.webp   the plan's lines only, in ink, on a clear background
#   <name>-paper.jpg  blank parchment the same size
# usage: professorhome/tools/ink-trace.sh professorhome/app/map/floorplan.jpg   (ImageMagick 6 or 7)
set -euo pipefail
src="$1"; out="${src%.*}"
im() { if command -v magick >/dev/null; then magick "$@"; else convert "$@"; fi; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
size="$(im "$src" -format '%wx%h' info:)"
# the paper with the ink lifted off (a closing wider than any line), then how far each pixel is from it
im "$src" -morphology Close Disk:8 -blur 0x3 "$tmp/lifted.png"
im "$src" "$tmp/lifted.png" -compose difference -composite -colorspace gray -level 6%,45% -gamma 0.9 "$tmp/alpha.png"
im -size "$size" xc:'#3a2213' "$tmp/alpha.png" -alpha off -compose copy-opacity -composite \
  -define webp:alpha-quality=85 -quality 82 "$out-ink.webp"
im -size "$size" radial-gradient:'#fadfbb'-'#e9c79c' \( -size "$size" xc:gray50 -attenuate 0.35 +noise Gaussian -blur 0x1.2 \) \
  -compose overlay -composite -quality 72 "$out-paper.jpg"
echo "wrote $out-ink.webp and $out-paper.jpg"
