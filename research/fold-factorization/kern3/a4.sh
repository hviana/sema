# held-out validation, 10 cells, 4 at a time
cd "$(dirname "$0")"
printf '%s\n' "11 1024 code" "11 1024 random" "11 1024 sensor" "11 1024 dna" "11 1024 records" "11 1024 walk" "12 256 code" "12 512 code" "12 2048 code" "13 1024 code" |
  xargs -P4 -L1 bash -c 'node a4.mjs $0 $1 $2 > a4-$2-$1-$0.json'
for f in a4-*.json; do echo "$f"; node tab2.mjs "$f"; done
