#!/bin/sh
# Every way to play, title to debrief, two at a time.   sh qa/play/ways.sh [port] [a|b]     one line per run; pictures in qa/play/shots/play/
port=${1:-3032}; half=${2:-}
run() { r=$(sh qa/play/turn.sh gpu timeout 420 node qa/play/story-ways.mjs port=$port "$@" 2>&1 | tail -6 | tr '\n' ' '); echo "[$*] $r"; }
a() { run mission=angola mode=cadet; run mission=jeddah-flood mode=engineer crew=1; run mission=angola mode=engineer lang=ar input=keyboard; run mission=jeddah-flood mode=cadet lang=ar size=390x844 input=touch; run mission=angola mode=cadet crew=1 size=390x844 input=touch; }
b() { run mission=jeddah-flood mode=cadet; run mission=angola mode=engineer; run mission=angola mode=engineer crew=1 lang=ar; run mission=jeddah-flood mode=engineer motion=reduced; run mission=jeddah-flood mode=cadet crew=1 reload=1; }
case "$half" in a) a;; b) b;; *) a & b & wait;; esac
