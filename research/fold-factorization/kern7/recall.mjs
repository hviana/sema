import*as F4 from"../kern4/fold4.mjs";import{Fold11}from"../kern6/fold11.mjs";import{Fold13}from"./fold13.mjs";
// EXACT similarities, no vectors: which kernel identifies an edited string among its near twins?   node ker.mjs <kind> <seed>
//   K(x,y) = sum_{i,j} sum_{m in M, m <= L(i,j)} a_m w_m(i) w_m(j) kappa(i-j)      L = length of the common match ending at (i,j);  a_m: content measure;  kappa: position kernel;  w = N^-s, N = occurrences of the m-gram within the window
import{rngs,sample}from"../kern4/corpora.mjs";import*as C6 from"../kern6/corp6.mjs";
const[kind,sd]=process.argv.slice(2),R=rngs(31000+ +sd),ri=k=>Math.floor(R()*k),Q=+(process.env.Q??40),NF=+(process.env.NF??80);
const LB=184,H=64,th=Array.from({length:H},(_,h)=>1/(4*Math.pow(256,(h+.5)/H)));const k1=Float64Array.from({length:4000},(_,d)=>th.reduce((s,t)=>s+Math.cos(t*d),0)/H);
const mk=(lo,hi)=>{const t=Array.from({length:H},(_,h)=>1/(lo*Math.pow(hi/lo,(h+.5)/H)));return Float64Array.from({length:700},(_,d)=>t.reduce((s,q)=>s+Math.cos(q*d),0)/H)};const TK={1:{},2:{},3:{}};for(let m=1;m<=32;m++){TK[1][m]=mk(m,256*m);TK[2][m]=mk(4,64*m);TK[3][m]=mk(Math.max(4,2*m),1024)}
const enc=s=>[...new TextEncoder().encode(s)];let U;
if(kind==="bits")U=()=>Array.from({length:60+ri(61)},()=>65+ri(2));else if(kind==="dna")U=()=>Array.from({length:60+ri(80)},()=>[65,67,71,84][ri(4)]);
else{const raw=new TextDecoder().decode(C6.KINDS.includes(kind)?C6.text("fin2",kind):C6.text("dev",kind));const S=[...new Set(raw.split(/(?<=[.!?:。])\s+|\n+/).map(x=>x.replace(/\s+/g," ").trim()))].map(enc).filter(b=>b.length>=40&&b.length<=160);U=()=>S[ri(S.length)]}
const al=kind==="bits"?[65,66]:kind==="dna"?[65,67,71,84]:enc("abcdefghijklmnopqrstuvwxyz 0123456789"),A=()=>al[ri(al.length)];
const sub=(b,f)=>{b=[...b];for(let t=0;t<Math.max(1,Math.round(f*b.length));t++)b[ri(b.length)]=A();return b},ins=(b,f)=>{b=[...b];for(let t=0;t<Math.round(f*b.length);t++)b.splice(ri(b.length),0,A());return b},del=(b,f)=>{b=[...b];for(let t=0;t<Math.round(f*b.length);t++)b.splice(ri(b.length),1);return b},swap=b=>{const n=b.length,p=[ri(n),ri(n),ri(n)].sort((x,y)=>x-y);return[...b.slice(0,p[0]),...b.slice(p[1],p[2]),...b.slice(p[0],p[1]),...b.slice(p[2])]};
// facts: half are twins of another one (two local changes)
const F=[];while(F.length<NF){const b=U();F.push(b);F.push(R()<.5?sub(b,2/b.length):swap(b))}
const E={sub25:b=>sub(b,.25),sub40:b=>sub(b,.4),ins25:b=>ins(b,.25),del25:b=>del(b,.25),mix:b=>del(ins(sub(b,.15),.1),.1),mid30:b=>b.slice(Math.floor(b.length*.35),Math.floor(b.length*.65)),swap2:b=>swap(swap(b))};
const Ms={one4:[[4,1]],one2:[[2,1]],one8:[[8,1]],"1-16":[1,2,4,8,16].map(m=>[m,1]),"2-16":[2,4,8,16].map(m=>[m,1]),"2-8":[2,4,8].map(m=>[m,1]),"4-16":[4,8,16].map(m=>[m,1]),"3-6":[3,4,5,6].map(m=>[m,1])};
const D=+(process.env.D??1024),AV=F4.alphabet(D,+sd),HE=new F4.TreeFold(D,AV,+sd,()=>null),cosv=(a,b)=>{let s=0,p=0,q=0;for(let d=0;d<D;d++){s+=a[d]*b[d];p+=a[d]*a[d];q+=b[d]*b[d]}return s/Math.sqrt(p*q||1)},bag=(ms)=>[b=>{const S=new Set();for(const m of ms)for(let i=m-1;i<b.length;i++)S.add(b.slice(i-m+1,i+1).join());return S},(a,b)=>{let s=0;for(const k of a)if(b.has(k))s++;return s/Math.sqrt(a.size*b.size||1)}];
const vec=(ms,form)=>{const f=new Fold13(D,AV,+sd,{ms,form});return[b=>f.fold(Uint8Array.from(b)),cosv]};const f11=new Fold11(D,AV,+sd);
const V={original:[b=>HE.fold(Uint8Array.from(b)),cosv],"fold 4 inv":[b=>f11.fold(Uint8Array.from(b)),cosv],"4 new":vec([4],"new"),"2-16 new":vec([2,4,8,16],"new"),"2-16 inv":vec([2,4,8,16],"inv"),"2-16 one":vec([2,4,8,16],"one"),"1-16 new":vec([1,2,4,8,16],"new"),"2-8 new":vec([2,4,8],"new"),"4-gram set":bag([4]),"2-16 set":bag([2,4,8,16]),};
const ed=(a,b)=>{let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}return-p[b.length]};
// exact kernel of the fold: depths 2,4,8,16, new units only, log position
const DP=[2,4,8,16],nov=b=>DP.map(m=>{const last=new Map(),w=new Uint8Array(b.length);for(let i=0;i<b.length;i++){const k=b.slice(Math.max(0,i-m+1),i+1).join();const p=last.get(k);w[i]=p===undefined||i-p>=184?1:0;last.set(k,i)}return w});
const Kx=(x,X,y,Y,pos)=>{const n=x.length,m=y.length;let prev=new Int16Array(m+1),cur=new Int16Array(m+1),s=0;for(let i=0;i<n;i++){for(let j=0;j<m;j++)if(x[i]===y[j]){const L=cur[j+1]=prev[j]+1;let c=0;for(let q=0;q<4;q++)if(DP[q]<=L)c+=X[q][i]*Y[q][j];if(c)s+=pos?c*.5*(k1[Math.abs(i-j)]+k1[Math.abs(n-i-m+j)]):c}else cur[j+1]=0;[prev,cur]=[cur,prev]}return s};
const N=F.map(nov),S1=F.map((b,i)=>Kx(b,N[i],b,N[i],1));const names=[],T={};const qs=[];for(const e in E){T[e]=[];for(let q=0;q<Q;q++){const t=ri(F.length);const x=E[e](F[t]);qs.push([e,t,x,nov(x),new Map()])}}
const ex=(q,f)=>{let v=q[4].get(f);if(v===undefined)q[4].set(f,v=Kx(q[2],q[3],F[f],N[f],1)/Math.sqrt(S1[f]));return v};
for(const nm of["original","fold 4 inv","2-16 new","2-16 inv","2-8 new","4-gram set","2-16 set"]){const[f,c]=V[nm],G=F.map(f),at=names.length;names.push(nm+" @1",nm+" @8",nm+" @24",nm+" 24+K");for(const e in E)for(let z=0;z<4;z++)T[e][at+z]=0;
 for(const q of qs){const g=f(q[2]),r=G.map((h,i)=>[c(g,h),i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).slice(0,24).map(x=>x[1]),same=i=>i===q[1]||String(F[i])===String(F[q[1]]);if(same(r[0]))T[q[0]][at]++;if(r.slice(0,8).some(same))T[q[0]][at+1]++;if(r.some(same))T[q[0]][at+2]++;let b=-1,w=0;for(const i of r){const s=ex(q,i);if(s>b){b=s;w=i}}if(same(w))T[q[0]][at+3]++}}
console.log(JSON.stringify({kind,sd,Q,names,T}));process.exit(0)
