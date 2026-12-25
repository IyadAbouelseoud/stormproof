#!/bin/sh
# Taking turns: several agents share one small computer.   sh qa/play/turn.sh <gpu|blender|measure|heavy> <command ...>
# gpu = anything that opens a browser on the game (two at once; three made the graphics chip drop a context); blender = any Blender run (one);
# heavy = long work on all processor cores, such as speech or sound rendering (one); measure = frame times: takes both gpu places, so nobody else uses the chip.
# Waits for its turn, runs, lets go. A place whose owner has died is taken over.
kind=$1; shift
need=1; slots=1
case "$kind" in gpu) slots=2;; measure) kind=gpu; slots=2; need=2;; esac
base="$(cd "$(dirname "$0")" && pwd)/shots"; mkdir -p "$base"
held=""; t=0
letgo() { for h in $held; do rm -f "$h/pid"; rmdir "$h" 2>/dev/null; done; held=""; }
trap letgo EXIT; trap 'exit 130' INT TERM HUP
while :; do
  i=1; got=$(echo $held | wc -w)
  while [ $i -le $slots ] && [ "$got" -lt $need ]; do
    d="$base/turn-$kind-$i"
    case " $held " in *" $d "*) ;; *)
      if mkdir "$d" 2>/dev/null; then echo $$ > "$d/pid"; held="$held $d"; got=$((got+1))
      else pid=$(cat "$d/pid" 2>/dev/null); if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then rm -f "$d/pid"; rmdir "$d" 2>/dev/null; fi; fi;;
    esac
    i=$((i+1))
  done
  [ "$got" -ge $need ] && break
  # Someone who needs both places does not sit on one while the other is busy, until it has waited so long that it would never get in.
  [ "$need" -gt 1 ] && [ $t -lt 90 ] && letgo
  sleep 2; t=$((t+2))
done
[ $t -gt 0 ] && echo "[turn] waited ${t}s for $kind" >&2
"$@"
