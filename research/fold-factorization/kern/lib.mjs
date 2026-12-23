import {readFileSync,readdirSync} from "node:fs";
const S=(process.env.SEMA_LAB+"/");process.env.SEMA_CUT="exact";
const L2=S+"/lab2/dist/src/";
const {contentLevels,cutKey}=await import(L2+"geometry.js");const {Alphabet}=await import(L2+"alphabet.js");
export const {makeKeyring,rng,cosine}=await import(L2+"vec.js");const {twoEndedSeat}=await import(L2+"sema.js");
export const D=1024,NS=8,W=4;export const space={D,seats:makeKeyring(D,NS,rng(1)),rand:rng(2),maxGroup:W};
export const al=new Alphabet(+(process.env.ALS??7),D,{roughness:.65,seedMask:0xa1fa17});
export const P=space.seats.map(s=>s.fwd);export const seat=(n,k)=>twoEndedSeat(NS,n,k);
export const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
// ---- trees: {k:[...]}|{i}; seats may be overridden with n.s
export function cutsOf(b){const {cuts,levels}=contentLevels(space,b);return cuts.map((c,i)=>({c,l:levels[i],r:cutKey(b,c)}))}
export function build(n,cs){ // force keyring bound, then group
 const o=[];let p=0;const f=t=>{while(t-p>NS){p+=NS;o.push({c:p,l:0,r:(Math.imul(p,2654435761)>>>0)})}};for(const x of cs){f(x.c);if(x.c>p&&x.c<n){o.push(x);p=x.c}}f(n);
 const e=[0,...o.map(x=>x.c),n];const segs=[];for(let i=0;i+1<e.length;i++){const k=[];for(let j=e[i];j<e[i+1];j++)k.push({i:j});segs.push(k.length>1?{k}:k[0])}
 const J=a=>a.length===1?a[0]:{k:a};
 const g=(it,st,L)=>{if(it.length===1)return it[0];const out=[],bt=[];const em=(a,b)=>{let h=a;while(b-h>NS){let best=h;for(let j=h+1;j<h+NS&&j<b-1;j++)if(st[j].l>st[best].l||(st[j].l===st[best].l&&st[j].r>=st[best].r))best=j;out.push(J(it.slice(h,best+1)));bt.push(st[best]);h=best+1}out.push(J(it.slice(h,b)))};
  let s=0;for(let i=0;i<=st.length;i++){const end=i===st.length;if(!end&&st[i].l<L)continue;em(s,i+1);if(!end)bt.push(st[i]);s=i+1}
  if(out.length===it.length){if(L<24)return g(it,st,L+1);const r=[];for(let i=0;i<it.length;i+=W)r.push(J(it.slice(i,i+W)));return g(r,st.filter((_,i)=>i%W===W-1),L)}return g(out,bt,L+1)};
 const t=g(segs,o,1);t.cs=o;return t}
export const semaTree=b=>build(b.length,cutsOf(b));
export function paths(t){const o=[];const w=(n,p)=>{if(!n.k){o[n.i]=p;return}n.k.forEach((c,j)=>w(c,[...p,n.s?n.s[j]:seat(n.k.length,j)]))};w(t,[]);return o}
export const height=n=>n.k?1+Math.max(...n.k.map(height)):0;
// ---- mechanisms.  each: (tree, bytes) -> raw vector
const Z=()=>new Float32Array(D);
const seats=(n,j)=>P[n.s?n.s[j]:seat(n.k.length,j)];
export const full=()=>function g(n,b){if(!n.k)return al.vecs[b[n.i]];const o=Z();n.k.forEach((c,j)=>{const v=g(c,b),p=seats(n,j);for(let d=0;d<D;d++)o[d]+=v[p[d]]});return o};
/** leaky: each level binds with sqrt(1-a) P_k + sqrt(a) I  = superposition over every subset of depths */
export const leaky=a=>{const x=Math.sqrt(1-a),y=Math.sqrt(a);return function g(n,b){if(!n.k)return al.vecs[b[n.i]];const o=Z();n.k.forEach((c,j)=>{const v=g(c,b),p=seats(n,j);for(let d=0;d<D;d++)o[d]+=x*v[p[d]]+y*v[d]});return o}};
/** leaky with a common level permutation instead of I: partial address still says at which depth */
/** suffix: sum over depths of the local address (leaf up): every subtree's gist, unplaced.  q = energy ratio per height */
export const suffix=(q,min=1)=>(t,b)=>{const H=height(t);const w=[];let s=0;for(let h=0;h<=H;h++){w[h]=h<min?0:q**(H-h);s+=w[h]}const A=Z();const g=n=>{if(!n.k)return{f:al.vecs[b[n.i]],h:0};const o=Z();let h=0;n.k.forEach((c,j)=>{const r=g(c);h=Math.max(h,r.h+1);const p=seats(n,j),v=r.f;for(let d=0;d<D;d++)o[d]+=v[p[d]]});if(n!==t){const m=Math.sqrt(w[h]/s);for(let d=0;d<D;d++)A[d]+=m*o[d]}return{f:o,h}};const r=g(t);const m=Math.sqrt(w[H]/s);for(let d=0;d<D;d++)A[d]+=m*r.f[d];return A};
/** prefix: sum over depths of the coarse address (root down): each node also stands as the bag of its bytes. q = energy ratio per level dropped */
export const prefix=q=>(t,b)=>{const H=height(t);let s=0;for(let h=0;h<=H;h++)s+=q**h;const g=(n,dep)=>{if(!n.k)return{u:al.vecs[b[n.i]],bag:al.vecs[b[n.i]]};const u=Z(),bag=Z();n.k.forEach((c,j)=>{const r=g(c,dep+1),p=seats(n,j);for(let d=0;d<D;d++){u[d]+=r.u[p[d]];bag[d]+=r.bag[d]}});const m=q**((H-dep)/2);for(let d=0;d<D;d++)u[d]+=m*bag[d];return{u,bag}};return g(t,0).u};
/** topology-free: a one-parameter group R^t, g(xy)=g(x)+R^|x| g(y).  planes rotate by theta_j; kernel k(t)=E cos(theta t) */
function thetas(kind,w){const r=rng(99);const o=new Float64Array(D/2);for(let j=0;j<D/2;j++){const u=(j+r())/(D/2);o[j]=kind==="exp"?Math.tan(Math.PI*(u-.5))/w:kind==="log"?(Math.PI/w)*(w**u)*(r()<.5?-1:1):0}return o}
export const group=(kind,w)=>{const th=thetas(kind,w);const rot=(v,t,o)=>{for(let j=0;j<D/2;j++){const c=Math.cos(th[j]*t),s=Math.sin(th[j]*t),x=v[2*j],y=v[2*j+1];o[2*j]+=c*x-s*y;o[2*j+1]+=s*x+c*y}};
 const f=(t,b)=>{const g=n=>{if(!n.k)return{v:al.vecs[b[n.i]],n:1};const o=Z();let at=0;for(const c of n.k){const r=g(c);rot(r.v,at,o);at+=r.n}return{v:o,n:at}};return g(t).v};f.rot=rot;return f};
/** same group with PERMUTATIONS ONLY: cyclic shift, over an alphabet coloured along the ring (AR(1), k(t)=rho^t) */
export const ring=w=>{const rho=Math.exp(-1/w);const V=al.vecs.map(v=>{const o=Z();let s=0;for(let d=0;d<3*D;d++){s=rho*s+v[d%D];o[d%D]=s}let n=0;for(const x of o)n+=x*x;n=Math.sqrt(n);return o.map(x=>x/n)});return(t,b)=>{const g=n=>{if(!n.k)return{v:V[b[n.i]],n:1};const o=Z();let at=0;for(const c of n.k){const r=g(c);for(let d=0;d<D;d++)o[d]+=r.v[(d-at%D+D)%D];at+=r.n}return{v:o,n:at}};return g(t).v}};
// ---- anchored SUM over scales: byte i's address at scale L is its offset from the last cut of level >= L; scales superpose, never compose.
const SC=5;const scalePerm=makeKeyring(D,SC,rng(77)).map(s=>s.fwd);
// mode 'rot': graded kernel exp(-|d|/(c W^L)); mode 'perm': powers of one permutation, kernel delta
const pow=(()=>{const p=makeKeyring(D,1,rng(78))[0].fwd;const t=[Uint32Array.from({length:D},(_,i)=>i)];return k=>{while(t.length<=k){const q=t[t.length-1];t.push(p.map(x=>q[x]))}return t[k]}})();
export const anchored=(mode,c=2,wt=()=>1)=>{const Ls=[...Array(SC).keys()];const th=Ls.map(L=>thetas("exp",c*W**L));let sw=0;for(const L of Ls)sw+=wt(L);
 return(t,b,vecs)=>{const V=vecs??al.vecs;const n=b.length;const G=Z();for(const L of Ls){const A=new Set((t.cs??[]).filter(x=>x.l>=L).map(x=>x.c));const o=Z();let a=0;for(let i=0;i<n;i++){if(A.has(i))a=i;const v=V[b[i]];if(mode==="rot"){const e=th[L],k=i-a;for(let j=0;j<D/2;j++){const q=e[j]*k,C=Math.cos(q),S=Math.sin(q);o[2*j]+=C*v[2*j]-S*v[2*j+1];o[2*j+1]+=S*v[2*j]+C*v[2*j+1]}}else{const q=pow(i-a);for(let d=0;d<D;d++)o[d]+=v[q[d]]}}
  const m=Math.sqrt(wt(L)/sw),p=scalePerm[L];for(let d=0;d<D;d++)G[d]+=m*o[p[d]]}return G}};
/** own-mean centring: every byte vector minus the stream's mean byte vector (linear in the stream at fixed length) */
export const centred=f=>(t,b)=>{const keep=al.vecs.slice();const m=Z();for(const x of b){const v=keep[x];for(let d=0;d<D;d++)m[d]+=v[d]/b.length}for(const x of new Set(b))al.vecs[x]=keep[x].map((y,d)=>y-m[d]);try{return f(t,b)}finally{for(let i=0;i<256;i++)al.vecs[i]=keep[i]}};
export const MECH={full:full(),"leaky .10":leaky(.1),"leaky .25":leaky(.25),"leaky .50":leaky(.5),"suffix .5":suffix(.5),"suffix 1":suffix(1),"prefix .3":prefix(.3),"prefix .6":prefix(.6),"group exp2":group("exp",2),"group exp8":group("exp",8),"group exp32":group("exp",32),"group log1k":group("log",1024),"ring 8":ring(8)};
// ---- corpora
const base=S+"/base/";const md=["docs/PHILOSOPHY.md",...readdirSync(base+"docs/architecture").map(f=>"docs/architecture/"+f)].map(f=>readFileSync(base+f,"utf8")).join("\n").replace(/[`*|#>-]+/g," ").replace(/\s+/g," ");const T=new TextEncoder().encode(md);
export const gen=(k,n,R)=>k==="text"?(o=>T.slice(o,o+n))(Math.floor(R()*(T.length-n))):k==="uniform"?Uint8Array.from({length:n},()=>R()*256):Uint8Array.from({length:n},()=>R()<.5?65:66);

const c=centred;export const MECH3={"full":full(),"full*":c(full()),"leaky .10*":c(leaky(.1)),"leaky .25*":c(leaky(.25)),"suffix .5*":c(suffix(.5)),"suffix 1*":c(suffix(1)),"prefix .3*":c(prefix(.3)),"group exp8*":c(group("exp",8)),"group exp32*":c(group("exp",32)),"group log1k*":c(group("log",1024)),"anch perm":anchored("perm"),"anch perm*":c(anchored("perm")),"anch rot2*":c(anchored("rot",2)),"anch rot1*":c(anchored("rot",1))};
