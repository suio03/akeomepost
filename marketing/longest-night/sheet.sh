#!/bin/sh
# sheet.sh <name> <t1> <t2> ... : stills at those seconds, side by side in out/<name>.png
cd "$(dirname "$0")"
name=$1; shift
list=$(echo "$@" | tr ' ' ',')
node render.mjs --stills "$list" >/dev/null || exit 1
n=$#
inputs=""; for f in out/stills/*.png; do inputs="$inputs -i $f"; done
ffmpeg -y -loglevel error $inputs -filter_complex "hstack=inputs=$n,scale=iw/2:-1" -frames:v 1 -update 1 "out/$name.png"
echo "out/$name.png"
