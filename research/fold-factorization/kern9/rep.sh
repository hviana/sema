cd "$(dirname "$0")/.."; export BAT=kern9/f9.mjs CORP=./corp10.mjs
for s in 41 42; do NF=60 NQ=24 kern9/run.sh kern9/rep/r-none$s kern9/rep/none$s; NF=300 NQ=12 kern9/run.sh kern9/rep/r-short$s kern9/rep/short$s; done
