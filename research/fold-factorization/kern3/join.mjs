process.env.SEMA_FOLD="band";const S=(process.env.SEMA_LAB+"/inv9/dist/src/");
const {joinRow,extent}=await import(S+"position.js");const{Mind}=await import(S+"index.js");const{perceive}=await import(S+"mind/primitives.js");const{rng}=await import(S+"vec.js");
const m=new Mind({seed:42});const D=1024,V=m.alphabet?.vecs??m.space.alphabet.vecs;
// independent direct definition, reconstructing the engine's constants from the note's text
const W=4,H=D>>2,broad=H/8,L=H-broad;const r=rng((0x5e3a)>>>0);const th=[],ks=[];
for(let h=0;h<L;h++){const lam=W*Math.pow(256,h/(L-1));th.push(1/lam);ks.push(lam<16?2:lam<128?3:4)}for(let h=L;h<H;h++){th.push(Math.PI*(h-L+r())/broad);ks.push(3)}
const A=[],Z=[];for(let b=0;b<256;b++){A.push(2*Math.floor(r()*512)+1);Z.push(Math.floor(r()*D))}
const sN=Math.sqrt(H/L),sR=Math.sqrt(H/broad);
export function direct(b){const n=b.length,g=new Float64Array(D);for(let i=0;i<n;i++){let rep=false;for(let j=i-1;j>=Math.max(3,i-16)&&!rep;j--)rep=b[j]===b[i]&&b[j-1]===b[i-1]&&b[j-2]===b[i-2]&&b[j-3]===b[i-3];
 for(const h of rep?Array.from({length:broad},(_,x)=>L+x):Array.from({length:L},(_,x)=>x)){const rd=d=>{ /* rho(b[i-1]) rho(b[i-2])... */ let a=1,z=0;for(let q=1;q<=Math.min(ks[h],i);q++){const c=b[i-q];z=(a*Z[c]+z)%D;a=a*A[c]%D}return V[b[i]][(a*d+z)%D]};const s=rep?sR:sN,o=4*h;const X=[rd(o),rd(o+1),rd(o+2),rd(o+3)].map(x=>x*s);const f=th[h]*i,e=th[h]*(n-1-i);g[o]+=X[0]*Math.cos(f)-X[1]*Math.sin(f);g[o+1]+=X[0]*Math.sin(f)+X[1]*Math.cos(f);g[o+2]+=X[2]*Math.cos(e)-X[3]*Math.sin(e);g[o+3]+=X[2]*Math.sin(e)+X[3]*Math.cos(e)}}return g}
const R=rng(5),ri=k=>Math.floor(R()*k);
const tree=(b,ar)=>{if(b.length===1)return V[b[0]];const k=Math.min(b.length,2+ri(ar-1));const c=new Set();while(c.size<k-1)c.add(1+ri(b.length-1));const e=[0,...[...c].sort((x,y)=>x-y),b.length];const o=[];for(let i=0;i<k;i++)o.push(tree(b.subarray(e[i],e[i+1]),ar));return joinRow(D,o)};
const nz=v=>{const q=Math.hypot(...v);return Array.from(v,x=>x/q)};const err=(a,b)=>{const x=nz(a),y=nz(b);let e=0;for(let d=0;d<D;d++)e=Math.max(e,Math.abs(x[d]-y[d]));return e};
let worst=0,cnt=0,wb=null;const gens={rand:n=>()=>ri(256),two:n=>()=>97+ri(2),one:n=>()=>97,per:n=>{const p=1+ri(24),c=Array.from({length:p},()=>ri(256));return i=>c[i%p]},mix:n=>{let x=0;return i=>{if(R()<.05)x=ri(3);return x?120:ri(4)}}};
for(const k in gens){let w=0;for(let t=0;t<120;t++){const n=2+ri(t<60?40:200),f=gens[k](n),b=Uint8Array.from({length:n},(_,i)=>f(i)),d=direct(b);const e=Math.max(err(tree(b,2),d),err(tree(b,8),d),err(perceive(m,b).v,d));w=Math.max(w,e)}console.log(k,"worst abs diff unit-norm",w)}
for(const n of[2000,20000,50000])for(const k of["one","per","rand","two"]){const f=gens[k](n),b=Uint8Array.from({length:n},(_,i)=>f(i)),d=direct(b);let t0=performance.now();const p=perceive(m,b).v;const t=performance.now()-t0;console.log(k,n,"engine",err(p,d),"bin-tree",err(tree(b,2),d),"|g|/√n",(Math.hypot(...d)/Math.sqrt(n)).toFixed(3),"ms",t.toFixed(0))}
process.exit(0)
