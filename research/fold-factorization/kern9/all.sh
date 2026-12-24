cd "$(dirname "$0")/.."; export BAT=kern9/f9.mjs CORP=./corp9.mjs
NF=300 NQ=12 kern9/run.sh kern9/fin/r-short31 kern9/fin/short31
NF=60 NQ=12 kern9/run.sh kern9/fin/r-none kern9/fin/none
NF=60 NQ=12 kern9/run.sh kern9/fin/r-synth kern9/fin/synth
NF=60 NQ=12 kern9/run.sh kern9/fin/r-rel kern9/fin/rel
NF=300 NQ=12 kern9/run.sh kern9/fin/r-short32 kern9/fin/short32
