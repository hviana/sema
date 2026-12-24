#!/bin/bash
# larger stores: runf4L.sh <set> <out> <seeds> <kinds> <NF> <NQ>
cd "$(dirname "$0")/.."; mkdir -p $2; : > $2/jobs; export NF=$5 NQ=$6
for s in $3; do for k in $4; do echo "1 En - baseT $1 $k $s ngram nodedup"; echo "1 Dn f7 inv13 $1 $k $s - nodedup"; done; done >> $2/jobs
one(){ t=$1; tag=$2; f=$3; out=$4; shift 4; p="${5:-}"; [ "$p" = - ] && p=""; if [ $t = 1 ]; then export SEMA_TIER=1 SEMA_POOL=1; else unset SEMA_TIER SEMA_POOL; fi; [ $f = - ] && f=""; SEMA_FOLD=$f node kern5/f4.mjs $1 $2 $3 $4 "$p" ${6:-} 2>/dev/null | grep '^{' | sed "s/\"sys\":\"[^\"]*\"/\"sys\":\"$tag\"/"; }; export -f one
xargs -P4 -L1 bash -c 'one "$0" "$1" "$2" '$2' "${@:3}"' < $2/jobs > $2/all.txt
echo done > $2/done
