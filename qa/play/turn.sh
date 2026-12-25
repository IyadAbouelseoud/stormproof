#!/bin/sh
# Taking turns: several agents share one small computer.   sh qa/play/turn.sh <gpu|blender|measure|heavy> <command ...>
# gpu = anything that opens a browser on the game (two at once; three made the graphics chip drop a context); blender = any Blender run (one);
# heavy = long work on all processor cores, such as speech or sound rendering (one); measure = frame times: takes both gpu places, so nobody else uses the chip.
# First come, first served. Runs when it is its turn, then lets go. The place or ticket of someone who has died is taken away.
kind=$1; shift
need=1; slots=1
case "$kind" in gpu) slots=2;; measure) kind=gpu; slots=2; need=2;; esac
base="$(cd "$(dirname "$0")" && pwd)/shots"; line="$base/line-$kind"; mkdir -p "$line"
held=""; t=0; ticket="$line/$(date +%s%N)-$$"; : > "$ticket"
letgo() { for h in $held; do rm -f "$h/pid"; rmdir "$h" 2>/dev/null; done; held=""; }
trap 'letgo; rm -f "$ticket"' EXIT; trap 'exit 130' INT TERM HUP
# Is anybody still waiting who came before me?
first() {
  for f in "$line"/*; do
    [ "$f" = "$ticket" ] && return 0
    kill -0 "${f##*-}" 2>/dev/null && return 1
    rm -f "$f"
  done
  return 0
}
while :; do
  if first; then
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
  fi
  sleep 1; t=$((t+1))
done
rm -f "$ticket"
[ $t -gt 0 ] && echo "[turn] waited ${t}s for $kind" >&2
"$@"
