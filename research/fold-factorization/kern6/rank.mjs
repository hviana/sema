// H[a,b]=phi(a+b), one plane: exact/numerical rank, for each phase family; also decorrelation of the family over P planes and the shift-by-one similarity.
import{rng}from"../kern3/lib30.mjs";const P=256,TW=2*Math.PI;const r=rng(7);
const tab=Array.from({length:65536},()=>TW*r());const om=Array.from({length:P},()=>TW*r()),lat=Array.from({length:P},(_,h)=>TW*(h+.5)/P);
const per=Array.from({length:P},()=>Array.from({length:8},()=>TW*r()));const w2=Array.from({length:P},()=>Array.from({length:8},()=>TW*r()));
const mix4=Array.from({length:P},()=>Array.from({length:4},()=>[TW*r(),TW*r()]));
export const F={ // -> [re,im]
 "pseudo-random (F7)":(h,n)=>{if(!n)return[1,0];const t=tab[(n*40503+h*2)%65536];return[Math.cos(t),Math.sin(t)]},
 "exponential, random w":(h,n)=>[Math.cos(om[h]*n),Math.sin(om[h]*n)],
 "exponential, lattice w":(h,n)=>[Math.cos(lat[h]*n),Math.sin(lat[h]*n)],
 "exponential, w=60deg":(h,n)=>[Math.cos(Math.PI/3*n),Math.sin(Math.PI/3*n)],
 "residue 8 x exponentials":(h,n)=>{const t=per[h][n%8]+w2[h][n%8]*Math.floor(n/8);return[Math.cos(t),Math.sin(t)]},
 "quadratic exp(i w n^2)":(h,n)=>{const t=om[h]*n*n;return[Math.cos(t),Math.sin(t)]},
 "sum of 4 exponentials/2":(h,n)=>{let a=0,b=0;for(const[w,q]of mix4[h]){a+=Math.cos(w*n+q)/2;b+=Math.sin(w*n+q)/2}return[a,b]},
};
// singular values of complex L x L Hankel via eigen of M M^H (Jacobi on 2L real symmetric) 
const sv=(f,h,L)=>{const m=2*L,A=Array.from({length:m},()=>new Float64Array(m));for(let a=0;a<L;a++)for(let b=0;b<L;b++){const[x,y]=f(h,a+b);A[a][b]=x;A[a][b+L]=-y;A[a+L][b]=y;A[a+L][b+L]=x}
 // one-sided Jacobi
 for(let sw=0;sw<30;sw++){let off=0;for(let p=0;p<m;p++)for(let q=p+1;q<m;q++){let al=0,be=0,ga=0;for(let i=0;i<m;i++){al+=A[p][i]**2;be+=A[q][i]**2;ga+=A[p][i]*A[q][i]}if(Math.abs(ga)<1e-13*Math.sqrt(al*be)+1e-300)continue;off++;const z=(be-al)/(2*ga),t=Math.sign(z||1)/(Math.abs(z)+Math.sqrt(1+z*z)),c=1/Math.sqrt(1+t*t),s=c*t;for(let i=0;i<m;i++){const x=A[p][i],y=A[q][i];A[p][i]=c*x-s*y;A[q][i]=s*x+c*y}}if(!off)break}
 return A.map(v=>Math.sqrt(v.reduce((s,x)=>s+x*x,0))).sort((a,b)=>b-a).filter((_,i)=>i%2===0)};
for(const[k,f]of Object.entries(F)){const o=[];for(const L of[8,16,32,64]){const s=sv(f,3,L),e=s.reduce((a,x)=>a+x*x,0);const rk=t=>{let c=0,i=0;while(c<e*(1-t*t)&&i<L)c+=s[i++]**2;return i};o.push(`L${L}: ${s.filter(x=>x>1e-9*s[0]).length}/${rk(.1)}/${rk(.5)}`)}
 let mod=0;for(let h=0;h<P;h++)for(let n=0;n<64;n++){const[x,y]=f(h,n);mod=Math.max(mod,Math.abs(Math.hypot(x,y)-1))}
 const G=d=>{let s=0;for(let h=0;h<P;h++)for(let n=1;n<33;n++){const[a,b]=f(h,n),[c,e]=f(h,n+d);s+=a*c+b*e}return s/P/32};
 const E=L=>{let s=0,s4=0;for(let h=0;h<P;h++){let a=0,b=0;for(let n=0;n<L;n++){const[x,y]=f(h,n);a+=x;b+=y}const e=a*a+b*b;s+=e;s4+=e*e}return[(s/P/L).toFixed(2),(s*s/s4/P).toFixed(2)].join("~")};
 console.log(k.padEnd(26),"rank exact/10%/50%:",o.join("  "),"| max||phi|-1|",mod.toFixed(2),"| G(1)",G(1).toFixed(2),"| energy/L ~ effective fraction of planes: L=16",E(16),"L=256",E(256),"L=4096",E(4096))}
