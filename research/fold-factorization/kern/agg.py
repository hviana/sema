import json,glob,statistics as st,sys
p=sys.argv[1]
for k,n in[("text",60),("text",500),("text",2000),("lowent",500)]:
    r=[]
    for f in sorted(glob.glob(f"{p}-sim-{k}-{n}-*.txt")):
        try:r.append(json.loads(open(f).read()))
        except Exception:print("FALHOU",f,open(f).read()[-300:])
    if not r:continue
    print(f"\n### {k} {n}B, {len(r)} sementes\n"+" "*28+"".join(c.rjust(9) for c in r[0]["cols"]))
    for m in r[0]["rows"]:print(m.ljust(28)+"".join(f"{st.mean(q['rows'][m][i] for q in r):9.3f}" for i in range(len(r[0]["cols"]))))
