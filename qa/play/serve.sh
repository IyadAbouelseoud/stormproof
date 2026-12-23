#!/bin/sh
# Builds a snapshot of the game and serves it, so that other people's edits do not reload the page under test.
#   sh qa/play/serve.sh [lane] [port]     default: 3011, folder shots/site; a lane builds into shots/site-<lane>. Each lane uses its own name and port.
# Leaves the server running if it already is; otherwise prints the command that starts it (run that in the background).
name=site${1:+-$1}; port=${2:-3011}
cd "$(dirname "$0")/../../web" || exit 1
VITE_QA=1 npx vite build --outDir "../qa/play/shots/$name" --emptyOutDir > "../qa/play/shots/build-$name.log" 2>&1 || { tail -20 "../qa/play/shots/build-$name.log"; exit 1; }
code=$(curl -s -o /dev/null -w "%{http_code}" "localhost:$port")
[ "$code" = 200 ] && echo "built and served on $port" || echo "built. Start the server once, in the background: cd web && npx vite preview --outDir ../qa/play/shots/$name --port $port --strictPort"
