#!/usr/bin/env bash
# Rebuild the lab from git: setup.sh <empty dir>   (run `npm install` in the repo first)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$(cd "$here" && git rev-parse --show-toplevel)"
lab="${1:?usage: setup.sh <empty dir>}"; mkdir -p "$lab"; lab="$(cd "$lab" && pwd)"
for t in base: inv:householder inv2:tiebreak+householder inv3:tiebreak+householder+tiles inv4:householder+commuting-transports inv9:band-spectrum lab2:lab-exports baseT:consumers inv13:occurrence-phase+consumers baseN:consumers+exact-identity inv16:novelty-weight+consumers; do
  d="$lab/${t%%:*}"; p="${t#*:}"; mkdir "$d"
  git -C "$repo" archive d81bcd6 | tar x -C "$d"
  if [ -n "$p" ]; then patch -s -p1 -d "$d" < "$here/patches/$p.patch"; fi
  ln -s "${SEMA_NODE_MODULES:-$repo/node_modules}" "$d/node_modules"
  (cd "$d" && node_modules/.bin/tsc)
done
cp -r "$here/kern" "$here/kern2" "$here/kern3" "$here/kern4" "$here/kern5" "$here/kern6" "$lab/"
echo "ready: export SEMA_LAB=$lab; cd $lab/kern; node alg.mjs"
