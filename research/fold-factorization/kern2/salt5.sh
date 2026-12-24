cd $SEMA_LAB/inv; F=$(for n in 02 03 09 14 15 154 155 16 188 24 29 36 53 56 63 65; do ls test/$n-*.mjs; done)
SEMA_SALT=$1 SEMA_ALPHA=iso node --test --test-concurrency=1 $F > ../t4-iso-$1.log 2>&1
