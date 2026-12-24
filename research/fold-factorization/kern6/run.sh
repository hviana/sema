#!/bin/bash
# run.sh <out> <jobs file> : "TAG RULES FOLD FORM COPY SET KIND SEED [prop] [nodedup]" per line
cd "$(dirname "$0")/.."; one(){ tag=$1; [ $2 = 1 ] && export SEMA_TIER=1 SEMA_POOL=1; f=$3; [ $f = - ]&&f=""; export SEMA_FOLD=$f SEMA_FORM=${4%%/*}; case $4 in */*) export SEMA_MS=${4#*/};; esac; p=$9; [ "$p" = - ]&&p=""; node ${BAT:-kern5/f4.mjs} $5 $6 $7 $8 "$p" $([ "${10:--}" = - ]||echo nodedup) 2>/dev/null | grep '^{' | sed "s/\"sys\":\"[^\"]*\"/\"sys\":\"$tag\"/"; }; export -f one
xargs -P4 -L1 bash -c 'one "$@"' _ < $2 > $1; echo done > $1.done
