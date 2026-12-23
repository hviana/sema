// operator checks + exact origin of the floor
import {BL,VIEW,addr,table,dsum,dsumRec,al,gen,rng,mean,cosine,build,cutsOf,D,full} from "./lib5.mjs";
const R=rng(41);const T=b=>build(b.length,cutsOf(b));
{const b=gen("text",700,R),cs=T(b).cs;for(const named of[false,true]){const ad=addr(cs,b,named),g=dsum(cs,b,{named});let bij=true,inv=0,nr=0;const s=new Float64Array(D);for(let i=0;i<700;i++){const t=table(ad,i);if(new Set(t).size!==D)bij=false;const v=al.vecs[b[i]],o=v.map((_,d)=>v[t[d]]),back=new Float32Array(D);t.forEach((k,d)=>back[k]=o[d]);for(let d=0;d<D;d++){if(back[d]!==v[d])inv++;s[d]+=o[d]}nr=Math.max(nr,Math.abs(Math.hypot(...o)-Math.hypot(...v)))}
 const r=dsumRec(cs,b,{named});const e=x=>Math.max(...g.map((y,d)=>Math.abs(y-x[d])));
 const V1=al.vecs,V2=al.vecs.map((_,i)=>al.vecs[(i*7+3)%256]),mix=V1.map((v,i)=>v.map((y,d)=>.3*y-1.7*V2[i][d]));const a1=dsum(cs,b,{named,V:V1}),a2=dsum(cs,b,{named,V:V2}),am=dsum(cs,b,{named,V:mix});
 console.log(named?"nomeada":"simples","| bijeção",bij,"| inversa exata",inv===0,"| Δnorma",nr.toExponential(1),"| erro soma direta vs tabelas",e(s).toExponential(1),"| erro recursiva",e(r.g).toExponential(1),"| linearidade",Math.max(...am.map((y,d)=>Math.abs(y-(.3*a1[d]-1.7*a2[d])))).toExponential(1))}}
console.log("\nORIGEM DO PISO entre textos alheios, por bloco/escala (n=1000). medido = cos do bloco; prev = colisões de endereço × Gram do alfabeto (sem ajuste)");
const M=8,n=1000,B=Array.from({length:M},()=>gen("text",n,R)),C=B.map(b=>T(b).cs);
const Gm=Array.from({length:256},(_,a)=>Float64Array.from({length:256},(_,c)=>{let s=0;for(let d=0;d<D;d++)s+=al.vecs[a][d]*al.vecs[c][d];return s}));
const H=(cs,b,named)=>addr(cs,b,named).map(A=>{const m=new Map();A.forEach(([q,o],i)=>{const k=q*1e6+o;let h=m.get(k);if(!h)m.set(k,h=new Map());h.set(b[i],(h.get(b[i])??0)+1)});return m});
const ip=(x,y,f)=>{let s=0;for(const[k,h]of x){const j=y.get(k);if(j)for(const[a,p]of h)for(const[c,q]of j)s+=p*q*f(a,c)}return s};
const cb=(x,y,B)=>{let s=0,p=0,q=0;for(let d=B.s;d<B.s+B.n;d++){s+=x[d]*y[d];p+=x[d]**2;q+=y[d]**2}return s/Math.sqrt(p*q)};
for(const named of[false,true]){const g=Object.fromEntries(["none","coord","alfa","corpus","seq"].map(v=>[v,B.map((b,i)=>dsum(C[i],b,{named,view:v}))]));const h=B.map((b,i)=>H(C[i],b,named));
 console.log((named?"NOMEADA":"SIMPLES").padEnd(8),"L  células/endereço  medido  prev  só-mesmo-byte | coord  alfabeto  corpus  sequência");
 BL.forEach((bl,L)=>{const pr=[],sb=[];const o={none:[],coord:[],alfa:[],corpus:[],seq:[]};for(let i=0;i<M;i++)for(let j=i+1;j<M;j++){const f=(a,c)=>Gm[a][c],e=(a,c)=>a===c?1:0;pr.push(ip(h[i][L],h[j][L],f)/Math.sqrt(ip(h[i][L],h[i][L],f)*ip(h[j][L],h[j][L],f)));sb.push(ip(h[i][L],h[j][L],e)/Math.sqrt(ip(h[i][L],h[i][L],e)*ip(h[j][L],h[j][L],e)));for(const v in o)o[v].push(cb(g[v][i],g[v][j],bl))}
 console.log("".padEnd(8),L,(mean(h.map(x=>n/x[L].size))).toFixed(1).padStart(12),"      ",[mean(o.none),mean(pr),mean(sb)].map(x=>x.toFixed(3)).join("  "),"        |",["coord","alfa","corpus","seq"].map(v=>mean(o[v]).toFixed(3)).join("   "))})}
const m2=v=>{let s=0;for(let i=0;i<4000;i++){}return s};
for(const k of ["none","coord","alfa","corpus"]){const V=VIEW[k];const c=new Float64Array(256);const b=gen("text",40000,rng(8));for(const x of b)c[x]++;const m=new Float64Array(D);for(let x=0;x<256;x++)for(let d=0;d<D;d++)m[d]+=V[x][d]*c[x]/b.length;console.log("|média do texto|² com vista",k,m.reduce((s,x)=>s+x*x,0).toFixed(4))}
