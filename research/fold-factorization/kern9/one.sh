cd "$(dirname "$0")/.."; export BAT=kern9/f9.mjs
for c in 3:corp9 4:corp10; do export CORP=./${c#*:}.mjs; NF=60 NQ=24 kern9/run4.sh kern9/one/r-none${c%:*} kern9/one/none${c%:*}; NF=300 NQ=12 kern9/run4.sh kern9/one/r-short${c%:*} kern9/one/short${c%:*}; done
NF=60 NQ=12 kern9/run4.sh kern9/one/r-synth kern9/one/synth
