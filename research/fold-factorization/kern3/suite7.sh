# suite7.sh <copy> <tag> <fold> [salt] : full suite in 2 halves
cd $SEMA_LAB/$1; export SEMA_FOLD=$3 SEMA_SALT=${4:-0}; ls test/*.test.mjs > $SEMA_LAB/files.$2
for h in 0 1; do node --test --test-concurrency=1 $(awk "NR%2==$h" ../files.$2) > ../s7-$2-$h.log 2>&1 & done; wait; echo ok > ../s7-$2.done
