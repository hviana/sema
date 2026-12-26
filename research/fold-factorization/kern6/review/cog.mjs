// recovery with part of the address unknown, novelty fold (form inv).  node cog.mjs <D> <task>   no original bytes are given except those named in the task.
//  joint   : position, n and two older context bytes known; the nearest context byte AND the content unknown (65,536 pairs)
//  where   : content + context known, position unknown (n candidates)
//  who     : content + position known + older context, nearest context byte unknown (256)
//  absent  : is this content at this address?  AUC of true unit against (a) same address other content (b) same content, other context
//  whole   : the entire string from (g,n) alone: left to right, content under the context just decoded, decoded units subtracted; share of strings exactly recovered and share of bytes before the first error
import*as F4 from"__LAB__/kern4/fold4.mjs";import{Fold11}from"__LAB__/kern6/fold11.mjs";import{sample,rngs}from"__LAB__/kern4/corpora.mjs";
const D=+process.argv[2],task=process.argv[3],V=F4.alphabet(D,1),R=rngs(977),F=new Fold11(D,V,1),K=F.k,LB=F.win;
const inv=(g,ctx,i,n)=>{ // B(ctx,i)^-1 g ; ctx = previous bytes, nearest first
 const x=new Float32Array(D);let a=1,z=0;for(let j=ctx.length;j>=1;j--){const c=ctx[j-1];z=(F.A[c]*z+F.Z[c])%D;a=F.A[c]*a%D}const f=F.cs(i),e=F.cs(n-1-i);let y=z;const put=v=>{x[y]=v;y+=a;if(y>=D)y-=D};for(let h=0,o=0;h<D>>2;h++,o+=4){put(g[o]*f[2*h]+g[o+1]*f[2*h+1]);put(-g[o]*f[2*h+1]+g[o+1]*f[2*h]);put(g[o+2]*e[2*h]+g[o+3]*e[2*h+1]);put(-g[o+2]*e[2*h+1]+g[o+3]*e[2*h])}return x};
const add=(g,ctx,i,n,b,u)=>{let a=1,z=0;for(let j=ctx.length;j>=1;j--){const c=ctx[j-1];z=(F.A[c]*z+F.Z[c])%D;a=F.A[c]*a%D}const f=F.cs(i),e=F.cs(n-1-i),v=V[b];let y=z;const nx=()=>{const q=v[y]*u;y+=a;if(y>=D)y-=D;return q};for(let h=0,o=0;h<D>>2;h++,o+=4){const p=nx(),q=nx(),r=nx(),s=nx(),c=f[2*h],d=f[2*h+1],c2=e[2*h],d2=e[2*h+1];g[o]+=p*c-q*d;g[o+1]+=p*d+q*c;g[o+2]+=r*c2-s*d2;g[o+3]+=r*d2+s*c2}};
const dot=(x,v)=>{let s=0;for(let d=0;d<D;d++)s+=x[d]*v[d];return s};const ctxOf=(b,i)=>{const c=[];for(let j=1;j<=K&&j<=i;j++)c.push(b[i-j]);return c};const w=(b,i)=>{let N=0;for(let t=i;t>=0&&i-t<LB;t--){let s=1;for(let j=0;j<=K&&s;j++)if((b[t-j]??-1)!==(b[i-j]??-1))s=0;N+=s}return 1/Math.sqrt(N)};
{const b=sample("dev","en",120,R),g=F.fold(b),h=new Float64Array(D);for(let i=0;i<b.length;i++)add(h,ctxOf(b,i),i,b.length,b[i],w(b,i));let e=0,m=0;for(let d=0;d<D;d++){e+=(g[d]-h[d])**2;m+=g[d]**2}if(e/m>1e-6)throw Error("reference unit differs from the fold "+e/m)}
const set=k=>k==="random"?Array.from({length:256},(_,i)=>i):[...new Set(sample("dev",k,20000,R))];
for(const kind of["en"])for(const n of[16,32,64,128]){const S=set(kind),T=task==="joint"?6:task==="whole"?16:20,I=task==="joint"?3:10;let ok=0,q=0,ok2=0,m2=0,m1=0;
 for(let t=0;t<T;t++){const b=sample("dev",kind,n,R),g=F.fold(b);
  if(task==="whole"){const r=Float64Array.from(g),out=[];let first=n;for(let i=0;i<n;i++){const cx=ctxOf(out,i),x=inv(r,cx,i,n);let m=-1e9,k=0;for(const c of S){const s=dot(x,V[c]);if(s>m){m=s;k=c}}out.push(k);if(k!==b[i]&&first===n){first=i}add(r,cx,i,n,k,-w(out,i))}q++;if(first===n)ok++;ok2+=first/n;continue}
  for(let z=0;z<I;z++){const i=K+Math.floor(R()*(n-K)),cx=ctxOf(b,i);q++;
   if(task==="joint"){let m=-1e9,k=0,c0=0;for(const c of S){const x=inv(g,[c,...cx.slice(1)],i,n);for(const y of S){const s=dot(x,V[y]);if(s>m){m=s;k=y;c0=c}}}if(k===b[i])ok2++;if(k===b[i]&&c0===cx[0])ok++}
   else if(task==="who"){let m=-1e9,c0=0;for(const c of S){const s=dot(inv(g,[c,...cx.slice(1)],i,n),V[b[i]]);if(s>m){m=s;c0=c}}if(c0===cx[0])ok++}
   else if(task==="where"){let m=-1e9,p=0;for(let j=0;j<n;j++){const s=dot(inv(g,cx,j,n),V[b[i]]);if(s>m){m=s;p=j}}if(p===i)ok++;if(Math.abs(p-i)<=2)ok2++}
   else{const s=dot(inv(g,cx,i,n),V[b[i]]),o=S[Math.floor(R()*S.length)],c=S[Math.floor(R()*S.length)];if(o!==b[i]){m1++;if(s>dot(inv(g,cx,i,n),V[o]))ok++}if(c!==cx[0]){m2++;if(s>dot(inv(g,[c,...cx.slice(1)],i,n),V[b[i]]))ok2++}}}}
 const f=x=>x.toFixed(2);console.log(`D${D} ${task} ${kind} n${n} chance ${(1/S.length).toFixed(3)}`,task==="absent"?`auc content ${f(ok/m1)} context ${f(ok2/m2)}`:task==="whole"?`exact ${f(ok/q)} prefix ${f(ok2/q)}`:`exact ${f(ok/q)}`+(task==="joint"?` content ${f(ok2/q)}`:task==="where"?` within2 ${f(ok2/q)}`:""))}
process.exit(0)
