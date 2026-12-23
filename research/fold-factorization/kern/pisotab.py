import json,glob,statistics as st,collections
R=[json.load(open(f)) for f in glob.glob("piso-*.json")]
rows=[(x["D"],x["seed"],r) for x in R for r in x["out"]]
vs=["original","1 só na medida","2 projeção","3 Householder","ctl refl. aleatória","ctl refl. adversa"]
print("PISO alheio, D=1024, 8 sementes: média [máx entre sementes] (previsto)")
for t in["regular","HEAD congelada","HEAD completa"]:
  print("--",t)
  for v in vs:
    o=v.ljust(22)
    for n in(500,2000,8000,32000):
      q=[(r["alheio"],r["prev"]) for D,s,r in rows if D==1024 and r["n"]==n and r["t"]==t and r["v"]==v]
      o+=f"  {st.mean(a for a,_ in q):6.3f} [{max(a for a,_ in q):5.2f}] ({st.mean(b for _,b in q):5.3f})"
    print(o)
q=[(r["alheio"],r["prev"]) for D,s,r in rows if r["t"]!="regular" and r["n"]>=2000 and r["v"] in("original","ctl refl. aleatória","ctl refl. adversa")]
print("erro abs médio da lei n>=2000:",round(st.mean(abs(a-b) for a,b in q),3),"casos",len(q),"pior",round(max(abs(a-b) for a,b in q),3))
print("\nOutras dimensões, HEAD completa, n=8000")
for D in(512,1024,2048):
  print(D,{v:round(st.mean(r["alheio"] for d,s,r in rows if d==D and r["n"]==8000 and r["t"]=="HEAD completa" and r["v"]==v),3) for v in vs})
print("\nDISTINGUIBILIDADE HEAD completa D=1024")
ks=["sub5%","indel.5%","|metades","|emb64","|rev","alheio","d'"]
for t in("HEAD congelada","HEAD completa"):
 for n in(500,2000,8000,32000):
  print(t,n,ks)
  for v in vs[:5]:print("  ",v.ljust(22),"  ".join(f"{st.mean(r[k] for D,s,r in rows if D==1024 and r['n']==n and r['t']==t and r['v']==v):7.3f}" for k in ks))
g=[x for x in R if x["D"]==1024 and any(r["n"]==2000 for r in x["out"])]
print("\nCONSTANTES/PERIÓDICAS",len(g));ks=list(g[0]["deg"]["original"]);print(" "*22,ks)
for v in vs:print(v.ljust(22),"  ".join(f"{st.mean(x['deg'][v][k] for x in g):8.3f}" for k in ks))
