#!/bin/sh
# One at a time: several agents share one small computer.   sh qa/play/turn.sh <gpu|blender|measure> <command ...>
# gpu = anything that opens a browser on the game (two at once); blender = any Blender run (one);
# measure = frame times: waits until nobody else uses the graphics chip. Waits for its turn, runs, lets go.
kind=$1; shift
if [ "$kind" = measure ]; then exec sh "$0" gpu-first sh "$0" gpu-second "$@"; fi
slots=1; from=1
case "$kind" in gpu) slots=2;; gpu-first) kind=gpu;; gpu-second) kind=gpu; from=2; slots=2;; esac
base="$(cd "$(dirname "$0")" && pwd)/shots"; mkdir -p "$base"
t=0
while :; do
  i=$from
  while [ $i -le $slots ]; do
    d="$base/turn-$kind-$i"
    if mkdir "$d" 2>/dev/null; then
      echo $$ > "$d/pid"
      trap 'rm -f "$d/pid"; rmdir "$d" 2>/dev/null' EXIT; trap 'exit 130' INT TERM HUP
      [ $t -gt 0 ] && echo "[turn] waited ${t}s for $kind" >&2
      "$@"; exit $?
    fi
    pid=$(cat "$d/pid" 2>/dev/null)
    if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then rm -f "$d/pid"; rmdir "$d" 2>/dev/null; fi
    i=$((i+1))
  done
  sleep 2; t=$((t+2))
done
