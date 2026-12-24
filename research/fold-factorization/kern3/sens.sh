# sens.sh <copy> <tag> <fold> <salt> <only-heavy?>
cd $SEMA_LAB/$1; SEMA_FOLD=$3 SEMA_SALT=$4 node --test --test-concurrency=1 $(cat ../sens.txt) > ../s8-$2-$4.log 2>&1
