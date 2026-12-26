#!/bin/sh
# Renders the graphics that titles.py wrote, one after the other, at 4K with a clear background.   sh trailer/titles.sh <name...>
cd "$(dirname "$0")" || exit 1; mkdir -p out/titles
for n in "$@"; do (cd titles/$n && npx hyperframes render --format mov --resolution landscape-4k -f 60 -w 1 -o ../../out/titles/new-$n.mov 2>&1 | grep -E "video ·|✗|rror" | head -4) && mv out/titles/new-$n.mov out/titles/$n.mov; done; echo titles done
