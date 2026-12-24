# mkj.sh <out> regimes... : all frozen arms
f=$1; shift; : > $f; for r in "$@";do echo "A 0 - x baseX $r - nodedup
B 1 - x dec18 $r - nodedup
Bs 1s - x dec18 $r - nodedup
Is 1s - x dec18 $r set nodedup
M 1 f7 one/2-4-8 dec18 $r - nodedup
Ms 1s f7 one/2-4-8 dec18 $r - nodedup" >> $f;done
