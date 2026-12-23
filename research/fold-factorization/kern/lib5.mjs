import * as l from "./lib4.mjs";export * from "./lib4.mjs";import {cutKey} from "../lab2/dist/src/geometry.js";
const {D,P,al,makeKeyring,rng}=l;const SC=5;
// D = 1024 split into 5 blocks; each block = two rings of coprime length (one permutation of large order)
export const BL=[[0,101,104],[205,101,104],[410,101,104],[615,101,104],[820,101,103]].map(([s,a,b])=>({s,a,b,n:a+b}));
const POOL=512;const T=BL.map((B,L)=>makeKeyring(B.n,POOL,rng(500+L)).map(p=>p.fwd));T.forEach((t,L)=>t[0]=Uint32Array.from({length:BL[L].n},(_,i)=>i)); // name 0 = stream start
const shiftIdx=(B,off)=>{const o=new Uint32Array(B.n),x=off%B.a,y=off%B.b;for(let d=0;d<B.a;d++)o[d]=(d-x+B.a)%B.a;for(let d=0;d<B.b;d++)o[B.a+d]=B.a+(d-y+B.b)%B.b;return o};
/** per byte, per scale: [name, offset] */
export function addr(cs,b,named){const n=b.length;return BL.map((_,L)=>{const A=new Map(cs.filter(x=>x.l>=L).map(x=>[x.c,named?1+cutKey(b,x.c)%(POOL-1):0]));let a=0,q=0;return Array.from({length:n},(_,i)=>{if(A.has(i)){a=i;q=A.get(i)}return[q,i-a]})})}
/** the address operator of one byte as ONE permutation table of D coordinates: out[d]=v[tab[d]] */
export const table=(ad,i)=>{const t=new Uint32Array(D);BL.forEach((B,L)=>{const[q,o]=ad[L][i],x=shiftIdx(B,o),p=T[L][q];for(let d=0;d<B.n;d++)t[B.s+d]=B.s+x[p[d]]});return t};
// ---- alphabet views (the alphabet itself is never touched)
const V0=al.vecs;const meanOf=h=>{const m=new Float64Array(D);let s=0;for(const x of h)s+=x;for(let x=0;x<256;x++)if(h[x])for(let d=0;d<D;d++)m[d]+=V0[x][d]*h[x]/s;return m};
const sub=(m)=>V0.map(v=>v.map((y,d)=>y-m[d]));const flatRing=V=>V.map(v=>{const o=Float32Array.from(v);for(const B of BL)for(const[s,m]of[[B.s,B.a],[B.s+B.a,B.b]]){let q=0;for(let d=s;d<s+m;d++)q+=o[d];q/=m;for(let d=s;d<s+m;d++)o[d]-=q}return o});
const hist=b=>{const h=new Float64Array(256);for(const x of b)h[x]++;return h};let R0=rng(4);const corp=hist(l.gen("text",60000,R0));
export const VIEW={none:V0,coord:flatRing(V0),alfa:sub(meanOf(new Float64Array(256).fill(1))),corpus:sub(meanOf(corp))};
const seqView=b=>sub(meanOf(hist(b)));
/** direct sum: g = sum_i (+)_L T_name R_L^off v_i */
export function dsum(cs,b,{named=false,view="none",V=null}={}){const vs=V??(view==="seq"?seqView(b):VIEW[view]);const n=b.length,g=new Float32Array(D);
 BL.forEach((B,L)=>{const an=[[0,0],...cs.filter(x=>x.l>=L).map(x=>[x.c,named?1+cutKey(b,x.c)%(POOL-1):0])];const f=new Float64Array(B.n);for(let c=0;c<an.length;c++){const[a,q]=an[c],e=c+1<an.length?an[c+1][0]:n;f.fill(0);for(let i=a;i<e;i++){const v=vs[b[i]],x=(i-a)%B.a,y=(i-a)%B.b;let s=B.s;for(let d=0;d<B.a;d++)f[d]+=v[s+(d>=x?d-x:d-x+B.a)];s=B.s+B.a;for(let d=0;d<B.b;d++)f[B.a+d]+=v[s+(d>=y?d-y:d-y+B.b)]}const p=T[L][q];for(let d=0;d<B.n;d++)g[B.s+d]+=f[p[d]]}});return g}
/** recursive form: F(cell) carries only the blocks still open; returns coordinate-additions too */
export function dsumRec(cs,b,{named=false}={}){const n=b.length,g=new Float32Array(D);let adds=0;const ed=[0,...cs.map(x=>x.c),n];let cells=[];
 const acc=(o,v,off,L0)=>{for(let L=L0;L<SC;L++){const B=BL[L],x=off%B.a,y=off%B.b;let s=B.s;for(let d=0;d<x;d++)o[s+d]+=v[s+d-x+B.a];for(let d=x;d<B.a;d++)o[s+d]+=v[s+d-x];s+=B.a;for(let d=0;d<y;d++)o[s+d]+=v[s+d-y+B.b];for(let d=y;d<B.b;d++)o[s+d]+=v[s+d-y];adds+=B.n}};
 for(let i=0;i+1<ed.length;i++){const f=new Float32Array(D);for(let j=ed[i];j<ed[i+1];j++)acc(f,V0[b[j]],j-ed[i],0);cells.push({a:ed[i],f,l:i?cs[i-1].l:99,q:i&&named?1+cutKey(b,ed[i])%(POOL-1):0})}
 for(let L=0;L<SC;L++){if(L){const nx=[];for(const c of cells)if(c.l>=L)nx.push(c);else{const h=nx[nx.length-1];acc(h.f,c.f,c.a-h.a,L)}cells=nx}const B=BL[L];for(const c of cells){const p=T[L][c.q];for(let d=0;d<B.n;d++)g[B.s+d]+=c.f[B.s+p[d]];adds+=B.n}}return{g,adds}}
