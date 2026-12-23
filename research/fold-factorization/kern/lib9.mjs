// address = local identity (byte's two-ended seat in its finest cell + anchor of the nearest end)  THEN  graded two-ended ordinal of the cell,
// coded by phase-shifted tiles: coordinate group q uses floor((ordinal+phase_q)/width_q).  One permutation of D per byte.
import {makeKeyring,rng} from "../inv/dist/src/vec.js";process.env.SEMA_CUT="exact";const {contentLevels,cutKey}=await import("../lab2/dist/src/geometry.js");
const mix=x=>{x=Math.imul(x^x>>>16,0x45d9f3b);x=Math.imul(x^x>>>16,0x45d9f3b);return(x^x>>>16)>>>0};const H=(...a)=>a.reduce((h,x)=>mix((h^x)+0x9e3779b9>>>0),17);
const NS=8;export const te=(i,k)=>i<(k+1)>>1?i:-(k-i);
export function cellsHead(b){const n=b.length,{cuts}=contentLevels({maxGroup:4,seats:{length:8}},b);const o=[0];for(const c of [...cuts,n]){while(c-o[o.length-1]>NS)o.push(o[o.length-1]+NS);if(c>o[o.length-1]&&c<n)o.push(c)}return o}
export class Tiled{constructor(D,{widths=[1,4,16,64],phases=8,name=true}={}){this.D=D;this.name=name;const G=widths.length*phases,s=Math.floor(D/G);this.g=[];for(let q=0;q<G;q++){const w=widths[q%widths.length],ph=Math.floor(q/widths.length);this.g.push({s:q*s,n:q===G-1?D-q*s:s,w,f:Math.floor(ph*w/phases)})}this.leaf=makeKeyring(D,256,rng(31)).map(p=>p.fwd);this.in=this.g.map((x,i)=>makeKeyring(x.n,256,rng(900+i)).map(p=>p.fwd))}
 /** a cell's own vector: bytes bound at their seat+anchor; depends on the cell's bytes and its two end windows only */
 leafPerm(seat,key){const h=H(seat>>>0,this.name?key:0);return[this.leaf[h%256],this.leaf[(h>>>8)%256]]}
 posPerm(q,ord){const x=this.g[q],t=Math.floor(((ord<0?-ord-1:ord)+x.f)/x.w),h=H(q,ord<0?1:0,t);return[this.in[q][h%256],this.in[q][(h>>>8)%256]]}
 fold(b,V,cells=cellsHead(b)){const D=this.D,n=b.length,out=new Float64Array(D),k=cells.length;const key=c=>c===0?0:c===n?1:cutKey(b,c)|2;const f=new Float64Array(D);
  for(let c=0;c<k;c++){const a=cells[c],e=c+1<k?cells[c+1]:n;f.fill(0);for(let i=a;i<e;i++){const s=te(i-a,e-a),[p,q]=this.leafPerm(s,key(s>=0?a:e)),v=V[b[i]];for(let d=0;d<D;d++)f[d]+=v[p[q[d]]]}
   const o=te(c,k);for(let q=0;q<this.g.length;q++){const x=this.g[q],[p,r]=this.posPerm(q,o);for(let d=0;d<x.n;d++)out[x.s+d]+=f[x.s+p[r[d]]]}}return out}
 table(b,i,cells=cellsHead(b)){const n=b.length,k=cells.length;let c=0;while(c+1<k&&cells[c+1]<=i)c++;const a=cells[c],e=c+1<k?cells[c+1]:n,key=z=>z===0?0:z===n?1:cutKey(b,z)|2,s=te(i-a,e-a),[p,q]=this.leafPerm(s,key(s>=0?a:e)),o=te(c,k),t=new Uint32Array(this.D);for(let g=0;g<this.g.length;g++){const x=this.g[g],[u,r]=this.posPerm(g,o);for(let d=0;d<x.n;d++)t[x.s+d]=p[q[x.s+u[r[d]]]]}return t}}
