process.env.SEMA_FOLD="band";const S=(process.env.SEMA_LAB+"/");const{readFileSync}=await import("node:fs");const mk=async c=>{const{Mind}=await import(S+c+"/dist/src/index.js");const{perceive}=await import(S+c+"/dist/src/mind/primitives.js");const m=new Mind({seed:42});return b=>perceive(m,b).v};const N=await mk("inv9"),H=await mk("base");const D=1024;
const dot=(a,b)=>{let s=0,x=0,y=0;for(let d=0;d<D;d++){s+=a[d]*b[d];x+=a[d]*a[d];y+=b[d]*b[d]}return s/Math.sqrt(x*y)};
let h=4;const ri=k=>{h=Math.imul(h^h>>>15,0x2c1b3c6d)+0x9e3779b9|0;return((h^h>>>13)>>>0)%k};
const st=(L,g)=>{const v=L.map(g);let q=0,m=0,mx=0,c=0;for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length;j++){const x=dot(v[i],v[j]);q+=x*x;m+=x;mx=Math.max(mx,Math.abs(x));c++}return`rms*32 ${(Math.sqrt(q/c)*32).toFixed(2)} mean ${(m/c).toFixed(3)} max|.| ${mx.toFixed(2)}`};
for(const n of[400,4000])for(const p of[1,16,17,20,32,64,1e9]){const L=Array.from({length:40},()=>{const c=Array.from({length:Math.min(p,n)},()=>ri(256));return Uint8Array.from({length:n},(_,i)=>c[i%c.length])});console.log("independent random streams, n",n,"period",p,"| HEAD",st(L,H),"| new",st(L,N))}
// one-byte difference in long texts
const T=new TextEncoder().encode(readFileSync(S+"base/docs/PHILOSOPHY.md","utf8"));for(const n of[100,400,4000,20000]){let a=0,b=0;for(let t=0;t<8;t++){const o=ri(T.length-n),x=T.slice(o,o+n),y=x.slice();const i=ri(n);y[i]=y[i]===88?89:88;a+=dot(H(x),H(y));b+=dot(N(x),N(y))}console.log("1 byte changed n",n,"HEAD",(a/8).toFixed(4),"new",(b/8).toFixed(4))}
// single byte change by position in short spans
const E=s=>new TextEncoder().encode(s);for(const s of["cat","1000","Paris","Valdora","account 4417"]){const x=E(s);console.log(s,[...x].map((_,i)=>{const y=x.slice();y[i]=122;return`${dot(H(x),H(y)).toFixed(2)}/${dot(N(x),N(y)).toFixed(2)}`}).join(" "))}
// 4-gram collision vs p^4
const C=(k)=>{const M=new Map();for(let i=0;i+k<=T.length;i++){const q=T.slice(i,i+k).join();M.set(q,(M.get(q)??0)+1)}let s=0;const n=T.length-k+1;for(const c of M.values())s+=c*(c-1)/(n*(n-1));return s};const p=C(1);for(const k of[3,4,5])console.log("p",p.toFixed(3),k+"-gram collision",C(k).toExponential(2),"p^k",(p**k).toExponential(2),"ratio",(C(k)/p**k).toFixed(0));
process.exit(0)
