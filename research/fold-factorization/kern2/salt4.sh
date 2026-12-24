cd $SEMA_LAB/inv4; F=$(for n in 02 03 09 14 15 154 155 16 188 24 29 36 53 56 63 65; do ls test/$n-*.mjs; done)
SEMA_SALT=$2 SEMA_FOLD=$1 node --test --test-concurrency=1 $F > ../t4-$(echo "${1:-head}" | tr : _)-$2.log 2>&1
