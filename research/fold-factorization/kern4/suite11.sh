# suite11.sh <copy> <tag> <fold> <salt>: full suite split in 4 independent parts
cd $SEMA_LAB/$1; export SEMA_FOLD=$3 SEMA_SALT=${4:-0}
for h in 0 1 2 3; do node --test --test-concurrency=1 $(ls test/*.test.mjs | awk "NR%4==$h") > ../s11-$2-$h.log 2>&1 & done; wait; echo ok > ../s11-$2.done
