// real engine tree fold vs lab TreeFold
const S="__LAB__/";
const G=await import(S+"base/dist/src/geometry.js"),{Alphabet}=await import(S+"base/dist/src/alphabet.js"),{makeKeyring}=await import(S+"base/dist/src/vec.js");const V=await import(S+"base/dist/src/vec.js");
const {Mind}=await import(S+"base/dist/src/index.js"),{SQliteStore}=await import(S+"base/dist/src/store-sqlite.js"),P=await import(S+"base/dist/src/mind/primitives.js");
const F4=await import(S+"kern4/fold4.mjs"),{sample,rngs}=await import(S+"kern4/corpora.mjs");const C6=await import(S+"kern6/corp6.mjs");
const m=new Mind({seed:5,store:new SQliteStore({path:":memory:"})});const raw=b=>G.bytesToTree(m.space??m._space,m.alphabet??m._alphabet,b).v;
const gist=b=>P.perceive(m,b).v;
const D=1024,cos=(a,b)=>{let s=0,p=0,q=0;for(let d=0;d<D;d++){s+=a[d]*b[d];p+=a[d]**2;q+=b[d]**2}return s/Math.sqrt(p*q)};
const A=F4.alphabet(D,5),H=new F4.TreeFold(D,A,5,()=>null);const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1],mean=a=>a.reduce((x,y)=>x+y)/a.length;
const R=rngs(701);
console.log("dim",gist(new Uint8Array(20).fill(65)).length);
const all={r:[],l:[],ri:[],li:[]};
for(const k of C6.KINDS)for(let t=0;t<12;t++){const b=C6.sample("fin2",k,2000,R),c=Uint8Array.from(b);for(let j=0;j<100;j++)c[Math.floor(R()*2000)]=b[Math.floor(R()*2000)];const a=[...b];for(let j=0;j<20;j++)a.splice(Math.floor(R()*a.length),0,b[Math.floor(R()*2000)]);const i=Uint8Array.from(a);all.r.push(cos(gist(b),gist(c)));all.l.push(cos(H.fold(b),H.fold(c)));all.ri.push(cos(gist(b),gist(i)));all.li.push(cos(H.fold(b),H.fold(i)))}
console.log("texts 5% sub  real med/mean",med(all.r).toFixed(3),mean(all.r).toFixed(3),"lab",med(all.l).toFixed(3),mean(all.l).toFixed(3),"| 1% ins real",med(all.ri).toFixed(3),"lab",med(all.li).toFixed(3));
for(const k of["const","per8","per37"])for(const n of[1024,8192,40000]){const R2=rngs(77);const o={r:[],l:[]};for(let t=0;t<4;t++){const b=sample("dev",k,n,R2),c=Uint8Array.from(b);c[8]^=85;o.r.push(1-cos(gist(b),gist(c)));o.l.push(1-cos(H.fold(b),H.fold(c)))}console.log(k,n,"1-cos sub start real",o.r.map(x=>x.toFixed(3)).join(" "),"lab",o.l.map(x=>x.toFixed(3)).join(" "))}
process.exit(0)
