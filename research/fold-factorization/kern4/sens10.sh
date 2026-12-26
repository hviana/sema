cd $SEMA_LAB/$1; SEMA_FOLD=$3 SEMA_SALT=$4 node --test --test-concurrency=1 $(cat ../kern4/sens.txt) > ../s10-$2-$4.log 2>&1
