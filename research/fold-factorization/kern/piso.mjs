const S=(process.env.SEMA_LAB+"/");const B=S+"inv/dist/src/";const{Mind,SQliteStore}=await import(B+"index.js");const{perceive}=await import(B+"mind/primitives.js");const{rng,cosine}=await import(B+"vec.js");const{twoEndedSeat}=await import(B+"sema.js");const{transform}=await import(B+"labalpha.js");
const{readFileSync,readdirSync}=await import("node:fs");const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+"/"+e.name):[d+"/"+e.name]);
const txt=[...walk(S+"base/docs"),...walk(S+"base/src").filter(f=>/\.ts$/.test(f))].filter(f=>/\.(md|ts)$/.test(f)).map(f=>readFileSync(f,"utf8")).join("\n").replace(/[`*|#>\-─═/]+/g," ").replace(/\s+/g," ");const T=new TextEncoder().encode(txt);
const [,,Ds,sd,Ns="500,2000,8000,32000"]=process.argv;const D=+Ds,seed=+sd;const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;const R=rng(1234+seed),ri=k=>Math.floor(R()*k);
const mk=mode=>{process.env.SEMA_ALPHA=mode;return new Mind({seed,store:new SQliteStore({path:":memory:",D})})};
const MODES=["none","proj","house","rand","worst"];const minds=Object.fromEntries(MODES.map(m=>[m,mk(m)]));const A=Object.fromEntries(MODES.map(m=>[m,minds[m].alphabet.vecs]));if(minds.none.space.D!==D)throw new Error("D");
const P=minds.none.space.seats.map(s=>s.fwd);const seat=(k,i)=>twoEndedSeat(P.length,k,i);
// skeleton of a real HEAD tree (built with the ORIGINAL alphabet), then refolded with any atoms
const skel=(b)=>{let i=0;const w=t=>t.kids?t.kids.map(w):i++;const s=w(perceive(minds.none,b));if(i!==b.length)throw new Error("folhas "+i+" "+b.length);return s};
const reg=n=>{let r=Array.from({length:n},(_,i)=>i);while(r.length>1){const o=[];for(let i=0;i<r.length;i+=4){const g=r.slice(i,i+4);o.push(g.length>1?g:g[0])}r=o}return r[0]};
const refold=(s,b,V)=>{const w=t=>{if(!Array.isArray(t))return V[b[t]];const o=new Float64Array(D);for(let i=0;i<t.length;i++){const v=w(t[i]),p=P[seat(t.length,i)];for(let d=0;d<D;d++)o[d]+=v[p[d]]}return o};return w(s)};
const strip=v=>{let s=0;for(const x of v)s+=x;s/=D;return Float64Array.from(v,x=>x-s)};
const cos=(a,b)=>{let s=0,p=0,q=0;for(let d=0;d<D;d++){s+=a[d]*b[d];p+=a[d]*a[d];q+=b[d]*b[d]}return s/Math.sqrt(p*q)};const nrm=v=>{let s=0;for(const x of v)s+=x*x;return Math.sqrt(s)};
const cat=(...x)=>{const o=new Uint8Array(x.reduce((s,y)=>s+y.length,0));let k=0;for(const y of x){o.set(y,k);k+=y.length}return o};
const tops={regular:(m,b)=>refold(reg(b.length),b,A[m]),"HEAD congelada":(m,b)=>refold(skel(b),b,A[m]),"HEAD completa":(m,b)=>perceive(minds[m],b).v};
const VAR={"original":["none",0],"1 só na medida":["none",1],"2 projeção":["proj",0],"3 Householder":["house",0],"ctl refl. aleatória":["rand",0],"ctl refl. adversa":["worst",0]};
const out=[];
for(const n of Ns.split(",").map(Number)){const M=n>9000?4:n>3000?6:8;const st=Math.floor(T.length/M);const base=Array.from({length:M},(_,i)=>{const o=i*st+ri(st-n);return T.slice(o,o+n)});
 const Xs={"sub5%":b=>b.map(x=>R()<.05?b[ri(n)]:x),"indel.5%":b=>{const c=[...b];for(let i=0;i<Math.max(1,n/400);i++){c.splice(ri(c.length),0,b[ri(n)]);c.splice(ri(c.length),1)}return Uint8Array.from(c)},"|metades":b=>cat(b.slice(n>>1),b.slice(0,n>>1)),"|emb64":b=>{const k=[];for(let i=0;i<n;i+=64)k.push(b.slice(i,i+64));for(let i=k.length-1;i>0;i--){const j=ri(i+1);[k[i],k[j]]=[k[j],k[i]]}return cat(...k)},"|rev":b=>b.slice().reverse()};
 const pert=Object.fromEntries(Object.entries(Xs).map(([k,f])=>[k,base.slice(0,Math.min(M,n>9000?2:4)).map(f)]));
 const h=new Float64Array(256);for(const b of base)for(const x of b)h[x]+=1/(n*M);const stat=V=>{const m=new Float64Array(D);for(let x=0;x<256;x++)if(h[x])for(let d=0;d<D;d++)m[d]+=h[x]*V[x][d];let s=0;for(const x of m)s+=x;return{eps:s*s/D,mu2:nrm(m)**2}};
 for(const t in tops){const G={};for(const m of MODES)G[m]={b:base.map(b=>tops[t](m,b)),p:Object.fromEntries(Object.entries(pert).map(([k,x])=>[k,x.map(b=>tops[t](m,b))]))};
  for(const v in VAR){const[m,s]=VAR[v],f=s?strip:x=>x;const g=G[m].b.map(f),u=[];for(let i=0;i<M;i++)for(let j=i+1;j<M;j++)u.push(cos(g[i],g[j]));const{eps,mu2}=stat(A[m]);const a=mean(u),r={n,t,v,alheio:a,"máx":Math.max(...u),prev:t==="regular"?(s?(mu2-eps)/(1-eps):(n*eps+mu2-eps)/(n*eps+1-eps)):s?0:n*eps/(1+n*eps)};for(const k in pert)r[k]=mean(G[m].p[k].map((x,i)=>cos(g[i],f(x))));const sdv=Math.sqrt(mean(u.map(x=>(x-a)**2)));r["d'"]=(r["sub5%"]-a)/sdv;r["|g|/√n"]=mean(G[m].b.map(nrm))/Math.sqrt(n);out.push(r)}}}
// constants / periodic, complete geometry
const e=s=>new TextEncoder().encode(s),q=(u,k)=>e(u.repeat(k));const pr={"a64/a65":[q("a",64),q("a",65)],"a505/a1010":[q("a",505),q("a",1010)],"a4040/a8080":[q("a",4040),q("a",8080)],"a4k/b4k":[q("a",4040),q("b",4040)],"a4k/Z4k":[q("a",4040),q("Z",4040)],"(ab)/(ba)4k":[q("ab",2020),q("ba",2020)],"(ab)2k/4k":[q("ab",1010),q("ab",2020)],"(abc)/(acb)4k":[q("abc",1340),q("acb",1340)],"(abcde)/(vwxyz)4k":[q("abcde",800),q("vwxyz",800)]};
const deg={};for(const v in VAR){const[m,s]=VAR[v],f=s?strip:x=>x;deg[v]={};for(const k in pr){const x=pr[k].map(b=>f(perceive(minds[m],b).v));deg[v][k]=cos(...x)}const raw=k=>nrm(f(refold(skel(q("a",k)),q("a",k),A[m])))/Math.sqrt(k);deg[v]["|a4040|/√n"]=raw(4040);deg[v]["|a16160|/√n"]=raw(16160)}
console.log(JSON.stringify({D,seed,out,deg}));process.exit(0)
