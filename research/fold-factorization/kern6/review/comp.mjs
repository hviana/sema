const S="__LAB__/";process.env.SEMA_FOLD="f7";
const n=await import(S+"inv15/dist/src/position.js"),{rng}=await import(S+"base/dist/src/vec.js");
const D=64,K=3,r=rng(+process.argv[2]||9),ri=k=>Math.floor(r()*k);
const vecs=Array.from({length:256},()=>{const v=new Float32Array(D);let q=0;for(let i=0;i<D;i++){v[i]=r()-.5;q+=v[i]**2}q=Math.sqrt(q);for(let i=0;i<D;i++)v[i]/=q;return v});n.registerAlphabet(vecs);const g=n.geometry(D),RE=1020/Math.log(256);
const def=b=>{const N=b.length,o=new Float64Array(D),M=new Map();for(let i=0;i<N;i++){let a=1,z=0;for(let j=Math.min(K,i);j>=1;j--){const c=b[i-j];z=(g.A[c]*z+g.Z[c])%D;a=g.A[c]*a%D}let u=1;if(i>=K){const k=(b[i-3]<<24|b[i-2]<<16|b[i-1]<<8|b[i]);const p=M.get(k)??[];p.push(i);M.set(k,p);let c=0;for(let t=p.length-1;t>=0&&i-p[t]<RE;t--)c++;u=1/Math.sqrt(c)}const v=vecs[b[i]];for(let d=0;d<D;d+=2){const h=d>>2,t=g.theta[h]*(d&2?N-1-i:i),x=v[(a*d+z)%D],y=v[(a*(d+1)+z)%D],c=Math.cos(t)*u,s=Math.sin(t)*u;o[d]+=x*c-y*s;o[d+1]+=x*s+y*c}}return o};
const LEN=[1,2,3,4,5,60,63,64,65,183,184,185,186,187,188,189,190,250,371,372,373,374,375,376,377,378,561,900];
const build=(b)=>{ // random tree with adversarial child lengths
 if(b.length===1)return vecs[b[0]];
 const row=[];let at=0;const mode=ri(3);while(at<b.length){let l=mode===0?1+ri(4):LEN[ri(LEN.length)];l=Math.min(l,b.length-at);if(l===b.length)l=Math.max(1,ri(b.length));row.push(b.subarray(at,at+l));at+=l}
 return n.joinRow(D,row.map(build))};
const gens=[L=>Uint8Array.from({length:L},()=>65+ri(2)),L=>new Uint8Array(L).fill(65),L=>{const p=180+ri(9),c=Array.from({length:p},()=>ri(256));return Uint8Array.from({length:L},(_,i)=>c[i%p])},L=>{const b=Uint8Array.from({length:L},()=>ri(256));const q=[1,2,3,4].map(()=>ri(256));for(let i=0;i+4<L;i+=[4,90,91,92,182,183,184,185,186,187][ri(10)])b.set(q,i);return b},L=>{const p=2+ri(100),c=Array.from({length:p},()=>ri(4));return Uint8Array.from({length:L},(_,i)=>r()<.01?ri(4):c[i%p])}];
let W=0,cnt=0;const t0=Date.now();while(Date.now()-t0<40000){const G=ri(gens.length),L=ri(4)===0?LEN[1+ri(LEN.length-1)]:5+ri(2200),b=gens[G](L),d=def(b),c=build(b);let x=0,m=0;for(let i=0;i<D;i++){x+=(d[i]-c[i])**2;m+=d[i]**2}const e=Math.sqrt(x/m);if(e>W){W=e;console.log("gen",G,"L",L,"err",e.toExponential(2))}cnt++}
console.log("trials",cnt,"max",W);
