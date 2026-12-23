import json,glob,sys,statistics as st
R=[json.load(open(f)) for f in sorted(glob.glob(sys.argv[1]))]
print(len(R),"sementes")
for n in sorted({r["n"] for r in R[0]["out"]}):
    L=[[r for r in x["out"] if r["n"]==n] for x in R];ks=[k for k in L[0][0] if k not in("n","m")]
    print(f"\n### {n} B\n"+" "*22+"".join(k.rjust(15) for k in ks))
    for i,r in enumerate(L[0]):print(r["m"].ljust(22)+"".join(f"{st.mean(x[i][k] for x in L):15.3f}" for k in ks))
ks=list(next(iter(R[0]["deg"].values())));print("\n"+" "*22+"".join(k.rjust(11) for k in ks))
for m in R[0]["deg"]:print(m.ljust(22)+"".join(f"{st.mean(x['deg'][m][k] for x in R):11.3f}" for k in ks))
