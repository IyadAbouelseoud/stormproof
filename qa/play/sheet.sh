#!/bin/sh
# Lays pictures on one sheet.  sh qa/play/sheet.sh out.jpg <columns> <cell width> a.jpg b.jpg ...
out=$1; cols=$2; w=$3; shift 3; n=$#; d=$(mktemp -d); i=0
for f in "$@"; do i=$((i+1)); ffmpeg -v error -y -i "$f" -vf "scale=$w:-2" "$d/$(printf %03d $i).png"; done
ffmpeg -v error -y -i "$d/%03d.png" -vf "tile=${cols}x$(( (n+cols-1)/cols )):padding=4" -frames:v 1 -q:v 3 "$out"; rm -f "$d"/*.png; rmdir "$d"
