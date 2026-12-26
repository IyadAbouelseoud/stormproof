#!/bin/sh
# Films every shot that is still missing at full quality, a few at a time, taking turns for the graphics chip. Safe to stop and start again.
#   sh trailer/film-all.sh <shot...>
cd "$(dirname "$0")/.." || exit 1
turn=/d/stormproof/qa/play/turn.sh
for pass in 1 2; do
  set -- "$@"; group=""; n=0
  for s in "$@" ''; do
    if [ -n "$s" ]; then [ -f "trailer/out/final/$s.mov" ] && continue; group="$group $s"; n=$((n+1)); [ $n -lt 3 ] && continue; fi
    [ -n "$group" ] && sh $turn gpu node trailer/film.mjs final $group --missing
    group=""; n=0
  done
done
for s in "$@"; do [ -f "trailer/out/final/$s.mov" ] || echo "STILL MISSING $s"; done; echo finished
