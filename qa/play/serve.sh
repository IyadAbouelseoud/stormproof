#!/bin/sh
# Builds a snapshot and serves it on 3011, so that other people's edits do not reload the page under test.
cd "$(dirname "$0")/../../web" || exit 1
VITE_QA=1 npx vite build --outDir ../qa/play/shots/site --emptyOutDir > ../qa/play/shots/build.log 2>&1 || { tail -20 ../qa/play/shots/build.log; exit 1; }
# Serve it once with: cd web && npx vite preview --outDir ../qa/play/shots/site --port 3011 --strictPort
curl -s -o /dev/null -w "served %{http_code}\n" localhost:3011
