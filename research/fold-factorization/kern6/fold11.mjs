// w from N = occurrences of the W-gram in the window (i-LAMBDA, i].  form "inv": 1/sqrt N ; "inc": sqrt N - sqrt(N-1)
import{Fold10}from"./fold10.mjs";export const LBAR=(1024-4)/Math.log(256);
export class Fold11 extends Fold10{constructor(D,V,seed,{form="inv",win=LBAR,...o}={}){super(D,V,seed,o);this.win=win;this.wf=form==="inv"?N=>1/Math.sqrt(N):N=>Math.sqrt(N)-Math.sqrt(N-1)}
 gaps(b){const n=b.length,k=this.k,o=new Float64Array(n).fill(Infinity),M=new Map();for(let i=0;i<n;i++){let h=Math.min(i,k)+1;for(let j=0;j<=k&&j<=i;j++)h=h*257+b[i-j]+1;let q=M.get(h);if(!q)M.set(h,q={a:[],s:0});q.a.push(i);while(i-q.a[q.s]>=this.win)q.s++;const N=q.a.length-q.s;if(N>1)o[i]=N}return o}}
