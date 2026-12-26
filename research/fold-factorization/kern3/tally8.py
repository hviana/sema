import re,glob,collections,sys
T=collections.defaultdict(lambda:collections.defaultdict(list));tot=collections.defaultdict(dict)
for f in sorted(glob.glob('s8-*.log')):
    m=re.match(r's8-(.+)-(\d+)\.log',f);t,s=m[1],m[2];n=0
    for l in open(f):
        if l.startswith('not ok'): T[re.sub(r'^not ok \d+ - ','',l.strip())[:100]][t].append(s);n+=1
    tot[t][s]=n
tags=sorted(tot);print({t:(sum(tot[t].values()),list(tot[t].values())) for t in tags});print(tags)
for k,v in sorted(T.items(),key=lambda x:-max(len(x[1][t]) for t in tags)):print(' '.join(str(len(v[t])).rjust(3) for t in tags),k)
