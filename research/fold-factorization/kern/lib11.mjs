// SEMIDIRECT FOLD.  state = (g, n).  Block A counts from the start, block B from the end; R = one-step rotation of the coordinate ring of each block (a permutation).
//   (g,n)·(h,m) = ( A: gA + R^n hA ,  B: R^m gB + hB , n+m )        <- parent from children only; associative; P_T(i)=R(T,C)·P_C(i)
// Gradualness: a FIXED circulant filter F = sum_j w_j R^j (permutation + superposition), applied once, at the root, to the measured vector. F commutes with every R.
import {cellsHead,te} from "./lib9.mjs";import {makeKeyring,rng} from "../inv/dist/src/vec.js";export {cellsHead};
const mix=x=>{x=Math.imul(x^x>>>16,0x45d9f3b);x=Math.imul(x^x>>>16,0x45d9f3b);return(x^x>>>16)>>>0};export const H=(...a)=>a.reduce((h,x)=>mix((h^x)+0x9e3779b9>>>0),17);
export const tri=ws=>t=>ws.reduce((s,w)=>s+Math.max(0,1-t/w),0)/ws.length;export const expo=T=>t=>Math.exp(-t/T);
export class Semi{constructor(D,{unit="cell",name="prev",kappa=null,split=true}={}){Object.assign(this,{D,unit,name,split});this.pool=makeKeyring(D,256,rng(31)).map(p=>p.fwd);this.n0=split?D>>1:D;this.blocks=split?[[0,D>>1],[D>>1,D-(D>>1)]]:[[0,D]];this.F=kappa?this.blocks.map(([,n])=>filt(n,kappa)):null}
 leaf(b,a,e,i){const s=this.unit==="byte"?0:te(i-a,e-a);const k=this.name==="prev2"?H(...b.subarray(Math.max(a,i-2),i)):this.name==="prev3"?H(...b.subarray(Math.max(a,i-3),i)):this.name==="prev"?(i>a?1+b[i-1]:0):this.name==="tail"?H(...b.subarray(Math.max(a,e-4),e)):0;const h=H(s>>>0,k);return[this.pool[h%256],this.pool[(h>>>8)%256]]}
 cell(b,a,e,V){const D=this.D,f=new Float64Array(D);for(let i=a;i<e;i++){const[p,q]=this.leaf(b,a,e,i),v=V[b[i]];for(let d=0;d<D;d++)f[d]+=v[p[q[d]]]}return{g:f,n:1}}
 rot(o,x,[s,n],k){k=((k%n)+n)%n;for(let d=0;d<n;d++)o[s+(d+k)%n]+=x[s+d]}
 join(kids){const o=new Float64Array(this.D);let N=0;for(const k of kids)N+=k.n;let at=0;for(const k of kids){this.rot(o,k.g,this.blocks[0],at);at+=k.n;if(this.split)this.rot(o,k.g,this.blocks[1],N-at)}return{g:o,n:N}}
 items(b,V){if(this.unit==="byte"){const D=this.D;return Array.from(b,(x,i)=>{const k=this.name==="prev2"?H(...b.subarray(Math.max(a,i-2),i)):this.name==="prev3"?H(...b.subarray(Math.max(a,i-3),i)):this.name==="prev"?(i?1+b[i-1]:0):0,h=H(0,k),p=this.pool[h%256],q=this.pool[(h>>>8)%256],f=new Float64Array(D),v=V[x];for(let d=0;d<D;d++)f[d]=v[p[q[d]]];return{g:f,n:1}})}const c=cellsHead(b);return c.map((a,j)=>this.cell(b,a,j+1<c.length?c[j+1]:b.length,V))}
 sharp(b,V){return this.join(this.items(b,V))}
 measure(g){if(!this.F)return g;const o=new Float64Array(this.D);this.blocks.forEach(([s,n],q)=>{const f=this.F[q];for(let j=0;j<n;j++){const w=f[j];if(Math.abs(w)<1e-7)continue;for(let d=0;d<n;d++)o[s+(d+j)%n]+=w*g[s+d]}});return o}
 fold(b,V){return this.measure(this.sharp(b,V).g)}}
export function filt(n,kappa){const S=new Float64Array(n);for(let k=0;k<n;k++){let s=0;for(let t=0;t<n;t++)s+=kappa(Math.min(t,n-t))*Math.cos(2*Math.PI*k*t/n);S[k]=Math.max(0,s)}const m=S.reduce((a,b)=>a+b)/n;const f=new Float64Array(n);for(let j=0;j<n;j++){let s=0;for(let k=0;k<n;k++)s+=Math.sqrt(S[k]/m)*Math.cos(2*Math.PI*k*j/n);f[j]=s/n}f.S=S;return f}
