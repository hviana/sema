// DENSITY FOLD: g = sum_i W(gap_i) R(i) C(b_{i-1..i-3}) v(b_i).  gap_i = distance to the previous occurrence of the same W-gram; W_h = min(1, gap/(turn*lambda_h))^beta.
// nothing is counted: an occurrence stands for the stretch since the previous one. beta=0: no weight.
import{Fold7}from"../kern4/fold7.mjs";
export class Fold9 extends Fold7{constructor(D,V,seed,{beta=1,turn=2*Math.PI,k=3,lo=4,hi=1024}={}){super(D,V,seed,{k,lo,hi,gap:0});this.beta=beta;this.turn=turn}
 gaps(b){const n=b.length,k=this.k,o=new Float64Array(n).fill(Infinity),last=new Map();for(let i=0;i<n;i++){let h=Math.min(i,k)+1;for(let j=0;j<=k&&j<=i;j++)h=h*257+b[i-j]+1;const p=last.get(h);if(p!==undefined)o[i]=i-p;last.set(h,i)}return o}
 w(gap,h){const x=gap*this.th[h]/this.turn;return x>=1?1:this.beta===1?x:Math.pow(x,this.beta)}
 fold(b,{ctx=null,vals=null}={}){const{D,H,k,A,Z}=this,n=b.length,g=new Float64Array(D),cb=ctx??b,vb=vals??b,gp=this.gaps(cb);
  for(let i=0;i<n;i++){const v=this.V[vb[i]];let a=1,z=0;for(let j=Math.min(k,i);j>=1;j--){const c=cb[i-j];z=(A[c]*z+Z[c])%D;a=A[c]*a%D}const F=this.cs(i),E=this.cs(n-1-i),q=gp[i],plain=q*this.th[H-1]>=this.turn;let y=z;const st=()=>{const x=v[y];y+=a;if(y>=D)y-=D;return x};
   for(let h=0,o=0;h<H;h++,o+=4){const x=st(),w=st(),X=st(),Y=st(),u=plain?1:this.w(q,h),c=F[2*h]*u,e=F[2*h+1]*u,c2=E[2*h]*u,e2=E[2*h+1]*u;g[o]+=x*c-w*e;g[o+1]+=x*e+w*c;g[o+2]+=X*c2-Y*e2;g[o+3]+=X*e2+Y*c2}}return g}}
