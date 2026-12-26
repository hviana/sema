import sys,re,glob,collections
T=collections.defaultdict(lambda:collections.defaultdict(set));N={}
for t in sys.argv[1:]:
  fs=sorted(glob.glob(f's10-{t}-*.log'));N[t]=[]
  for f in fs:
    L=[re.sub(r'^\s*not ok \d+ - ','',x).strip() for x in open(f,errors='ignore') if re.match(r'^not ok',x)];N[t].append(len(L))
    for x in L:T[x][t].add(f)
for t in N:print(t,sum(N[t]),N[t])
for k,v in sorted(T.items(),key=lambda x:-max(len(y) for y in x[1].values())):print(' '.join(str(len(v[t])).rjust(3) for t in sys.argv[1:]),k[:120])
