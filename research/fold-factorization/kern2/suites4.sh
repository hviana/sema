cd $SEMA_LAB/inv4
ls test/*.test.mjs | xargs -n1 basename >/dev/null
for f in affine:2:7:0 cell:1:0:0 affine:2:7:.3 cell:4:4:1 byte:4:8:.5; do echo $f; done | xargs -P2 -I{} bash -c 'SEMA_FOLD={} timeout 1200 node --test --test-concurrency=1 test/*.test.mjs > ../s4-$(echo {} | tr : _).log 2>&1'
echo ok > ../s4.done
