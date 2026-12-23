import * as l from "./lib.mjs";export * from "./lib.mjs";const {D,P,al,makeKeyring,rng}=l;
export const SC=5;const Q=makeKeyring(D,SC,rng(77)).map(s=>s.fwd);const RG=[[0,509],[509,D-509]];
/** o += rot(v,off): one permutation raised to a power = two coprime cyclic shifts */
const addRot=(o,v,off)=>{for(const[s,m]of RG){const k=off%m;for(let d=k;d<m;d++)o[s+d]+=v[s+d-k];for(let d=0;d<k;d++)o[s+d]+=v[s+d-k+m]}};
const add=(o,v)=>{for(let d=0;d<D;d++)o[d]+=v[d]};
/** RECURSIVE anchored sum. F(cell)=sum_kids R^off F(kid) (homomorphism: F depends on the cell's bytes only); G=sum_L Q_L sum_cells F. permute+add only. */
export function anch(cs,b,{centre=true,beta=0,skew=[],only=null}={}){const n=b.length;let V=al.vecs,m=null;if(centre||beta){const h=new Uint32Array(256);for(const x of b)h[x]++;m=new Float32Array(D);for(let x=0;x<256;x++)if(h[x])for(let d=0;d<D;d++)m[d]+=V[x][d]*h[x]/n;if(centre){V=V.slice();for(let x=0;x<256;x++)if(h[x])V[x]=al.vecs[x].map((y,d)=>y-m[d])}}
 let cells=[];const ed=[0,...cs.map(x=>x.c),n];for(let i=0;i+1<ed.length;i++){const f=new Float32Array(D);for(let j=ed[i];j<ed[i+1];j++)addRot(f,V[b[j]],j-ed[i]);cells.push({a:ed[i],f,l:i?cs[i-1].l:99})}
 const G=new Float32Array(D);let ops=n;for(let L=0;L<SC;L++){if(L){const nx=[];for(const c of cells){if(c.l>=L)nx.push({a:c.a,f:Float32Array.from(c.f),l:c.l});else{const h=nx[nx.length-1];addRot(h.f,c.f,c.a-h.a);ops++}}cells=nx}
  if(only!==null&&L!==only)continue;const s=new Float32Array(D);for(const c of cells){if(skew.includes(L))addRot(s,c.f,1);else add(s,c.f);ops++}const p=Q[L],w=1/Math.sqrt(SC);for(let d=0;d<D;d++)G[d]+=w*s[p[d]]}
 if(beta){const w=Math.sqrt(beta*n);for(let d=0;d<D;d++)G[d]+=w*m[P[0][d]]}G.ops=ops;return G}
