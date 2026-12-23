import json,glob,statistics as st
for D in(1024,512):
    R=[json.load(open(f)) for f in glob.glob(f"recup-{D}-*.json")];print(D,len(R),"sementes")
    ks=["ruído ex@1","ruído ex@10","ruído idx@1","ruído idx@10","trecho60% ex@1","trecho60% idx@1","ruído longos","trecho60% longos","ruído margem","alheio"]
    print(ks)
    for v in R[0]["res"]:print(v.ljust(22),"  ".join(f"{st.mean(r['res'][v][k] for r in R):.3f}[{min(r['res'][v][k] for r in R):.2f}-{max(r['res'][v][k] for r in R):.2f}]" for k in ks))
    for k in ks[:6]:
        d=[r["res"]["3 Householder"][k]-r["res"]["original"][k] for r in R];print("  ganho House.",k,round(st.mean(d),3),"sementes que melhoram",sum(x>0 for x in d),"/",len(d))
