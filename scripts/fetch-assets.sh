#!/usr/bin/env bash
# Downloads free CC0 (public domain) 3D models from Kenney (https://kenney.nl)
# via the series-ai/jam-ready-assets mirror, embeds their external textures and
# compresses them with meshopt so they stay small inside the Android bundle.
#
# Requirements: curl, node/npx (uses @gltf-transform/cli)
# Usage: bash scripts/fetch-assets.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/src/assets/models/kenney"
TMP="${TMPDIR:-/tmp}/payback-assets"
BASE="https://media.githubusercontent.com/media/series-ai/jam-ready-assets/main"
GT="${GT:-npx --yes @gltf-transform/cli@4}"

mkdir -p "$OUT" "$TMP"

# kit_dir | local prefix | texture files | models
fetch_kit() {
  local kit_path="$1" prefix="$2" textures="$3"; shift 3
  local dir="$TMP/$prefix"
  mkdir -p "$dir/Textures"
  for tex in $textures; do
    [ -s "$dir/Textures/$tex" ] || curl -fsSL -o "$dir/Textures/$tex" "$BASE/$kit_path/Textures/$tex"
  done
  for model in "$@"; do
    local src="$dir/$model.glb"
    local dst="$OUT/${prefix}_${model}.glb"
    [ -s "$src" ] || curl -fsSL -o "$src" "$BASE/$kit_path/$model.glb"
    # copy → embeds external textures into a self-contained GLB
    $GT copy "$src" "$dir/$model.embedded.glb" >/dev/null
    $GT optimize "$dir/$model.embedded.glb" "$dst" \
      --compress meshopt --texture-compress false --simplify false \
      --instance false --palette false --flatten false --join false >/dev/null
    echo "  ✓ $(basename "$dst") ($(du -k "$dst" | cut -f1) KB)"
  done
}

echo "Kenney Car Kit (vehicles)"
fetch_kit "kenney-car-kit/3D/vehicles-racing/Models/GLB%20format" car "colormap.png" \
  sedan sedan-sports hatchback-sports suv suv-luxury taxi police ambulance firetruck \
  garbage-truck delivery van truck truck-flat race race-future tractor-police cone box

echo "Kenney City Kit Commercial (downtown + shops)"
fetch_kit "kenney-city-kit-commercial/3D/city/Models/GLB%20format" com "colormap.png" \
  building-a building-b building-c building-d building-e building-f building-g \
  building-h building-i building-j building-k building-l building-m building-n \
  building-skyscraper-a building-skyscraper-b building-skyscraper-c \
  building-skyscraper-d building-skyscraper-e detail-awning-wide detail-parasol-a

echo "Kenney City Kit Suburban (houses)"
fetch_kit "kenney-city-kit-suburban/3D/city/Models/GLB%20format" sub "colormap.png" \
  building-type-a building-type-b building-type-c building-type-d building-type-e \
  building-type-f building-type-g building-type-h building-type-i building-type-j \
  building-type-k building-type-l building-type-m building-type-n building-type-o \
  building-type-p building-type-q building-type-r building-type-s building-type-t \
  building-type-u fence-1x4 fence-low planter tree-large tree-small

echo "Kenney City Kit Industrial (factories)"
fetch_kit "kenney-city-kit-industrial/3D/city/Models/GLB%20format" ind "colormap.png" \
  building-a building-b building-c building-d building-e building-f building-g \
  building-h building-l building-m building-n building-q building-r building-t \
  chimney-large chimney-medium detail-tank

echo "Kenney Blocky Characters (animated NPCs)"
CHAR_TEX=""
for c in a b c d e f g h i j k l m n o p q r; do CHAR_TEX="$CHAR_TEX texture-$c.png"; done
fetch_kit "kenney-blocky-characters/3D/characters/Models/GLB%20format" chr "$CHAR_TEX" \
  character-a character-b character-c character-d character-e character-f \
  character-g character-h character-i character-j character-k character-l \
  character-m character-n character-o character-p character-q character-r

echo "Done → $OUT"
