import json,sys,glob,statistics as st
R=[json.load(open(f)) for f in sorted(glob.glob(sys.argv[1]))];ks=list(next(iter(R[0].values())));print(len(R),"sementes")
W=int(sys.argv[2]) if len(sys.argv)>2 else 99
def f(m,k):
    x=[r[m][k] for r in R]
    return "/".join(f"{st.mean(y[i] for y in x):.2f}" for i in range(3)) if isinstance(x[0],list) else f"{st.mean(x):.3f}"
for a in range(0,len(ks),W):
    c=ks[a:a+W];w=[max(len(k),7,*(len(f(m,k)) for m in R[0]))+2 for k in c];print(" "*28+"".join(k.rjust(z) for k,z in zip(c,w)))
    for m in R[0]:print(m.ljust(28)+"".join(f(m,k).rjust(z) for k,z in zip(c,w)))
    print()
