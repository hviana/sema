import re,glob,collections
F=collections.defaultdict(collections.Counter);T=collections.defaultdict(list)
for f in sorted(glob.glob("t4-*.log")):
    m,s=re.match(r"t4-(.*)-(\d)\.log",f).groups();t=open(f).read()
    if "# fail" not in t:print("INCOMPLETO",f);continue
    x=re.findall(r"^not ok \d+ - (.*)",t,re.M);T[m].append(len(x))
    for y in x:F[y[:95]][m]+=1
ms=sorted(T);print({m:(sum(T[m]),T[m]) for m in ms});print(ms)
for y,c in sorted(F.items(),key=lambda z:-sum(z[1].values())):print(*[str(c[m]).rjust(3) for m in ms],y)
