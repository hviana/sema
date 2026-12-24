# best possible commutant metric against ALL test/63 contracts at once: maximise the worst margin over the whole spectrum (sequential LP, multi-start)
import json,numpy as np,sys
from scipy.optimize import linprog
d=json.load(open("f1.json"));u=sys.argv[1];T=64;G=65
th=np.pi*np.arange(G)/(G-1);A=np.cos(np.outer(np.arange(T+1),th)) # kappa=A@s, s>=0,sum s=1
fl={"text":(.68,.77,.28),"uniform":(.70,.79,.17),"sparse":(.68,.84,.64),"lowent":(.64,.81,.71),"records":(.68,.79,.26),"ramp":(.44,.80,.17)}
r=d[u];con=[]
def prep(L):a=np.array(L);return [a[:,i,:]@A for i in range(3)]
P={k:{q:prep(r[q][k]) for q in("lead","trail","un")} for k in fl}
N=np.array([c for c,_ in r["norm"]])@A;ln=np.array([n for _,n in r["norm"]])
def cosg(X,s):
    a,b,c=[M@s for M in X];b=np.maximum(b,1e-6);c=np.maximum(c,1e-6);z=np.sqrt(b*c);v=a/z
    return v,X[0]/z[:,None]-v[:,None]*(X[1]/(2*b)[:,None]+X[2]/(2*c)[:,None])
def margins(s,use):
    m=[];g=[];n=[]
    for k,(a,b,c) in fl.items():
        for q,f in(("lead",a),("trail",b)):
            v,J=cosg(P[k][q],s);i=np.argsort(v)[len(v)//2]
            if "inv" in use:m.append(v[i]-f);g.append(J[i]);n.append(k+" "+q)
        v,J=cosg(P[k]["un"],s)
        if "un" in use:
            for i in np.argsort(-v)[:3]:m.append(c-v[i]);g.append(-J[i]);n.append(k+" alheio")
    if "norm" in use:
        w=np.sqrt(np.maximum(N@s,1e-6)/ln);J=N/(2*w*ln)[:,None]
        for i in range(len(w)):m+= [w[i]-.75,1.25-w[i]];g+=[J[i],-J[i]];n+=["norma"]*2
    return np.array(m),np.array(g),n
def solve(use,starts=8):
    best=(-9,None);rng=np.random.default_rng(1)
    for st in range(starts):
        s=np.ones(G)/G if st==0 else rng.dirichlet(np.ones(G)*.3)*.7+.3/G;tr=.02;m,g,n=margins(s,use);cur=m.min()
        for it in range(150):
            c=np.zeros(G+1);c[-1]=-1;Aub=np.hstack([-g,np.ones((len(m),1))]);z=linprog(c,A_ub=Aub,b_ub=m-g@s,A_eq=[[1]*G+[0]],b_eq=[1],bounds=[(max(0,x-tr),x+tr) for x in s]+[(None,None)],method="highs")
            if z.x is None:break
            t=z.x[:G];m2,g2,n2=margins(t,use)
            if m2.min()>cur+1e-6:s,m,g,n,cur=t,m2,g2,n2,m2.min();tr*=1.3
            else:
                tr/=2
                if tr<1e-5:break
        if cur>best[0]:best=(cur,s,[n[i] for i in np.argsort(m)[:4]])
    return best
for nm,use in(("só invariância a deslocamento",["inv"]),("invariância + alheios",["inv","un"]),("invariância + norma",["inv","norm"]),("todos",["inv","un","norm"])):
    b=solve(use);k=A@b[1];print(u,nm.ljust(32),f"pior margem {b[0]:+.3f}",("SATISFAZ" if b[0]>=0 else "VIOLA"),"Σκ²",round(float(1+2*(k[1:]**2).sum()),2),"κ1..4",np.round(k[1:5],2),"ativos:",sorted(set(b[2])))
