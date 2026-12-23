import json,glob,statistics as st
R=[json.load(open(f)) for f in glob.glob("recup2-*.json")];ks=["ruído ex@1","ruído ex@10","ruído idx@1","ruído idx@10","trecho60% ex@1","trecho60% ex@10","ruído longos","ruído margem","alheio"];print(len(R),ks)
for v in R[0]["res"]:print(v.ljust(22),"  ".join(f"{st.mean(r['res'][v][k] for r in R):.3f}" for k in ks))
