// ONE FAMILY, every piece switchable:  g = sum_i  R(offsets) . Q(context) . U(occurrence) v(b_i)
//  ks: context length per scale [[lambda<, k]...];  orth: true = every A_i is an orthogonal matrix (deeper context permutes INSIDE its band), false = BAND's band-wise read of different permutations
//  rot: false = no position;  route: BAND's reserved eighth;  occ: null | {gram, side:"L"|"LR", base} = r-th occurrence of the gram draws an independent transport
import{rng,alphabet,TreeFold,PlaneFold,Alphabet}from"../kern3/lib30.mjs";export{rng,alphabet,TreeFold,PlaneFold,Alphabet};
const gcd=(a,b)=>b?gcd(b,a%b):a;
const mix=(h,x)=>{h=Math.imul(h^x,0x9e3779b1);h^=h>>>15;h=Math.imul(h,0x85ebca6b);return(h^h>>>13)>>>0};
export class Fold{constructor(D,V,seed,{lo=4,hi=1024,ks=[[16,2],[128,3],[1e9,4]],orth=true,rot=true,route=false,occ=null,theta=null}={}){Object.assign(this,{D,V,orth,rot,route,occ});const H=this.H=D>>2,r=rng(seed^0x99);
  const units=m=>{const c=[];for(let a=1;a<m;a++)if(gcd(a,m)===1)c.push(a);return c.length?c:[1]};this.units=units;const cop=units(D);this.A=new Uint32Array(65536);this.Z=new Uint32Array(65536);for(let i=0;i<65536;i++){this.A[i]=cop[Math.floor(r()*cop.length)];this.Z[i]=Math.floor(r()*D)}
  this.th=new Float64Array(H);const nb=route?Math.ceil(H/8):0,L=H-nb;this.L=L;this.g=[];for(let h=0;h<L;h++){const lam=lo*Math.pow(hi/lo,h/Math.max(1,L-1));this.th[h]=theta?theta(h,L,r):1/lam;const k=ks.find(q=>lam<q[0])[1];const q=this.g[this.g.length-1];if(q&&q.k===k)q.to=h+1;else this.g.push({at:h,to:h+1,k})}for(let h=L;h<H;h++)this.th[h]=Math.PI*(h-L+r())/nb;
  // block permutations: for step j the coordinates of all planes whose k>=j
  this.kmin=this.g[0].k;this.kmax=this.g[this.g.length-1].k;this.blk=[];for(let j=this.kmin+1;j<=this.kmax;j++){const at=4*this.g.find(q=>q.k>=j).at,m=4*L-at,c=units(m);this.blk[j]={at,m,A:Uint32Array.from({length:257},()=>c[Math.floor(r()*c.length)]),Z:Uint32Array.from({length:257},()=>Math.floor(r()*m))}}
  this.sn=route?Math.sqrt(H/L):1;this.sb=route?Math.sqrt(H/nb):1}
 // coordinate source table of unit i: out[d] = v[src[d]] (no rotation)
 compose(b,i,k,a=1,z=0){const D=this.D;for(let j=Math.min(k,i);j>=1;j--){const c=b[i-j];z=(this.A[c]*z+this.Z[c])%D;a=this.A[c]*a%D}return[a,z]}
 occs(b){const n=b.length,{gram,side="L",win=0}=this.occ;const cnt=(rev)=>{const M=new Map(),o=new Int32Array(n);for(let t=0;t<n;t++){const i=rev?n-1-t:t;let k="";if(i<gram-1){k="^"+i}for(let j=0;j<gram&&i-j>=0;j++)k+=String.fromCharCode(b[i-j]);const c=M.get(k)??0;o[i]=c;M.set(k,c+1)}return o};return[cnt(false),side==="LR"?cnt(true):null]}
 unit(b,i,rep,oc,out){const{D,V}=this,v=V[b[i]];if(rep){const[a,z]=this.compose(b,i,3);out.fill(0);let y=(a*4*this.L+z)%D;for(let d=4*this.L;d<D;d++){out[d]=v[y]*this.sb;y+=a;if(y>=D)y-=D}return}
  if(!this.orth){out.fill(0);for(const q of this.g){const[a,z]=this.compose(b,i,q.k);let y=(a*4*q.at+z)%D;for(let d=4*q.at;d<4*q.to;d++){out[d]=v[y]*this.sn;y+=a;if(y>=D)y-=D}}return}
  // orthogonal: full-D transport by the occurrence and the kmin nearest bytes, then block permutations for the farther ones
  let a=1,z=0;const oL=oc?oc[0][i]:0,oR=oc&&oc[1]?oc[1][i]:oL;const two=oL!==oR;const start=o=>{if(!o)return[1,0];const h=1024+mix(0x51ed,o)%60000;return[this.A[h],this.Z[h]]};
  const go=(o)=>{const[a0,z0]=start(o);return this.compose(b,i,this.kmin,a0,z0)};let y;const src=this.src??=new Int32Array(D),t=this.t??=new Float32Array(D);
  // occurrence transport is applied INNERMOST (before the context), once per side when the two counts differ: then each half reads a different permutation -> to stay orthogonal it acts inside the two halves of the coordinates of v's transport
  {const[a1,z1]=go(oL);y=z1;for(let d=0;d<D;d++){t[d]=v[y];y+=a1;if(y>=D)y-=D}}
  if(two){const[a0,z0]=start(oR);const m=D>>1,A=a0|1,Z=z0%m;const[a1,z1]=go(0),[aL,zL]=start(oL);const AL=aL|1,ZL=zL%m;/* halves: left planes = coords 4h,4h+1; right = 4h+2,4h+3 */const w=this.w??=new Float32Array(D);y=z1;for(let d=0;d<D;d++){w[d]=v[y];y+=a1;if(y>=D)y-=D}const li=e=>((e>>1)<<2)|(e&1);for(let e=0;e<m;e++){const s1=oL?(AL%m*e+ZL)%m:e,s2=oR?(A%m*e+Z)%m:e;t[li(e)]=w[li(s1)];t[li(e)+2]=w[li(s2)+2]}}
  for(let j=this.kmin+1;j<=this.kmax;j++){const B=this.blk[j];if(i-j<0)continue;const c=b[i-j],A=B.A[c];let q=B.Z[c];const w=this.w2??=new Float32Array(D);for(let e=0;e<B.m;e++){w[e]=t[B.at+q];q+=A;if(q>=B.m)q-=B.m}t.set(w.subarray(0,B.m),B.at)}
  out.set(t)}
 fold(b,{ctx=null,vals=null}={}){const D=this.D,n=b.length,g=new Float64Array(D),u=new Float32Array(D),H=this.H,th=this.th;const cb=ctx??b;let last=null;if(this.route)last=new Map();const oc=this.occ?this.occs(cb):null;
  for(let i=0;i<n;i++){let rep=false;if(last&&i>=3){const key=((cb[i]<<24)|(cb[i-1]<<16)|(cb[i-2]<<8)|cb[i-3])>>>0,o=last.get(key);rep=o!==undefined&&i-o<=16;last.set(key,i)}
   const vb=vals?this.V[vals[i]]:this.V[b[i]];const sv=this.V;this.V={[cb[i]]:vb};this.unit(cb,i,rep,oc,u);this.V=sv;this.add(g,u,i,n-1-i)}return g}
 add(g,u,f,e){const H=this.H,th=this.th,D=this.D;if(!this.rot){for(let d=0;d<D;d++)g[d]+=u[d];return}let F=this.cs(f),E=this.cs(e);for(let h=0,o=0;h<H;h++,o+=4){let c=F[2*h],s=F[2*h+1];g[o]+=u[o]*c-u[o+1]*s;g[o+1]+=u[o]*s+u[o+1]*c;c=E[2*h];s=E[2*h+1];g[o+2]+=u[o+2]*c-u[o+3]*s;g[o+3]+=u[o+2]*s+u[o+3]*c}}
 cs(o){this.C??=new Map();let r=this.C.get(o);if(r)return r;r=new Float32Array(2*this.H);for(let h=0;h<this.H;h++){r[2*h]=Math.cos(this.th[h]*o);r[2*h+1]=Math.sin(this.th[h]*o)}if(this.C.size>30000)this.C.clear();this.C.set(o,r);return r}}
/** hashed bag controls: k-gram, optional coarse interpolated position (pos bytes per cell) */
export class Bag{constructor(D,seed,k,pos=0){Object.assign(this,{D,seed,k,pos});this.m=new Map()}v(h){let x=this.m.get(h);if(!x){const r=rng(h);x=Float32Array.from({length:this.D},()=>r()<.5?-1:1);if(this.m.size>60000)this.m.clear();this.m.set(h,x)}return x}
 fold(b){const g=new Float64Array(this.D);for(let i=this.k-1;i<b.length;i++){let h=this.seed;for(let j=0;j<this.k;j++)h=mix(h,b[i-j]+1);const put=(h,w)=>{const x=this.v(h);for(let d=0;d<this.D;d++)g[d]+=w*x[d]};if(!this.pos)put(h,1);else{const p=i/this.pos,q=Math.floor(p),f=p-q;put(mix(h,q+1000),Math.cos(f*Math.PI/2));put(mix(h,q+1001),Math.sin(f*Math.PI/2))}}return g}}
export const nz=v=>{let s=0;for(const x of v)s+=x*x;s=Math.sqrt(s)||1;const o=new Float32Array(v.length);for(let i=0;i<o.length;i++)o[i]=v[i]/s;return o};
export const dot=(a,b)=>{let s=0;for(let d=0;d<a.length;d++)s+=a[d]*b[d];return s};export const norm=v=>Math.sqrt(dot(v,v));
