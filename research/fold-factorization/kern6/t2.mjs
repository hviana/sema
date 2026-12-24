// first look: similarity under edits, noise, norm
import*as F4 from"../kern4/fold4.mjs";import{Fold7}from"../kern4/fold7.mjs";import{Fold10,pw}from"./fold10.mjs";import{sample,rngs}from"../kern4/corpora.mjs";
const seed=+(process.argv[2]??3),D=1024,V=F4.alphabet(D,seed),R=rngs(900+seed),{TreeFold,Fold,dot,norm}=F4;const cos=(a,b)=>dot(a,b)/norm(a)/norm(b);
const M={HEAD:new TreeFold(D,V,seed,()=>null),BAND:new Fold(D,V,seed,{orth:false,route:true}),F7:new Fold7(D,V,seed),none:new Fold10(D,V,seed),"64,.5":new Fold10(D,V,seed,{wf:pw(64,.5)}),"64,1":new Fold10(D,V,seed,{wf:pw(64,1)}),"400,.5":new Fold10(D,V,seed,{wf:pw(400,.5)}),"400,1":new Fold10(D,V,seed,{wf:pw(400,1)}),"6434,.5":new Fold10(D,V,seed,{wf:pw(6434,.5)}),"6434,1":new Fold10(D,V,seed,{wf:pw(6434,1)})};
const ri=m=>Math.floor(R()*m);const sub=(b,m)=>{const x=Uint8Array.from(b);for(let j=0;j<m;j++){const i=ri(b.length);x[i]=b[ri(b.length)]^(R()<.5?1+ri(7):0)}return x};
const ins=(b,m)=>{const x=[...b];for(let j=0;j<m;j++)x.splice(ri(x.length+1),0,ri(256));return Uint8Array.from(x)},del=(b,m)=>{const x=[...b];for(let j=0;j<m;j++)x.splice(ri(x.length),1);return Uint8Array.from(x)};
const T=6;for(const[kind,n]of JSON.parse(process.argv[3])){const S={};for(const k in M)S[k]=[0,0,0,0,0,0,0];const sm=[];for(let t=0;t<T;t++)sm.push(sample("dev",kind,n,R));const m=Math.max(1,Math.round(n*.05));
 const X=sm.map(b=>[b,sub(b,m),ins(b,Math.max(1,m>>2)),del(b,Math.max(1,m>>2)),(()=>{const l=n>>1,a=l>>1;return b.slice(a,a+l)})()]);
 for(const k in M){const g=X.map(r=>r.map(x=>M[k].fold(x)));let q=0;g.forEach((r,t)=>{for(let j=1;j<5;j++)S[k][j-1]+=cos(r[0],r[j])/T;S[k][4]+=norm(r[0])/Math.sqrt(n)/T;for(let u=0;u<t;u++){S[k][5]+=cos(r[0],g[u][0]);S[k][6]+=cos(r[0],g[u][0])**2;q++}});S[k][5]/=q;S[k][6]=Math.sqrt(S[k][6]/q)}
 console.log(kind,n,"  sub5% ins1.25% del1.25% crop½ | norm | noise mean, rms");for(const k in M)console.log("  "+k.padEnd(9),S[k].map(x=>x.toFixed(2)).join("  "))}
process.exit(0)
