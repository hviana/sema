// NOVELTY FOLD: g = sum_i w(gap_i) R(i) C(ctx) v(b_i): every operator is a scalar times an orthogonal matrix. w a function of the gap to the previous occurrence of the same W-gram only.
import{Fold9}from"./fold9.mjs";
export class Fold10 extends Fold9{constructor(D,V,seed,{wf=g=>1,...o}={}){super(D,V,seed,o);this.wf=wf}
 fold(b,{ctx=null,vals=null,gp=null}={}){const{D,H,k,A,Z}=this,n=b.length,g=new Float64Array(D),cb=ctx??b,vb=vals??b;gp??=this.gaps(cb);
  for(let i=0;i<n;i++){const v=this.V[vb[i]],u=gp[i]===Infinity?1:this.wf(gp[i]);let a=1,z=0;for(let j=Math.min(k,i);j>=1;j--){const c=cb[i-j];z=(A[c]*z+Z[c])%D;a=A[c]*a%D}const F=this.cs(i),E=this.cs(n-1-i);let y=z;const st=()=>{const x=v[y]*u;y+=a;if(y>=D)y-=D;return x};
   for(let h=0,o=0;h<H;h++,o+=4){const x=st(),w=st(),X=st(),Y=st(),c=F[2*h],e=F[2*h+1],c2=E[2*h],e2=E[2*h+1];g[o]+=x*c-w*e;g[o+1]+=x*e+w*c;g[o+2]+=X*c2-Y*e2;g[o+3]+=X*e2+Y*c2}}return g}}
export const pw=(l,b)=>g=>g>=l?1:Math.pow(g/l,b);
