// what one unit costs, by kernel shape
const D=1024,M=D-1,H2=512;const v=Float32Array.from({length:D},Math.random),F=Float32Array.from({length:H2},Math.random),B=Float32Array.from({length:H2},Math.random),out=new Float32Array(D),I=Int32Array.from({length:D},(_,i)=>(i*77+13)&M);
function head(out,v,I){for(let d=0;d<D;d++)out[d]+=v[I[d]]}
function plain(out,v,a,y,F,B){const a2=2*a,a3=3*a,a4=4*a;for(let h=0,o=0;h<H2;h+=2,o+=4){const x=v[y&M],w=v[(y+a)&M],x2=v[(y+a2)&M],w2=v[(y+a3)&M];y=(y+a4)&M;let c=F[h],e=F[h+1];out[o]+=x*c-w*e;out[o+1]+=x*e+w*c;c=B[h];e=B[h+1];out[o+2]+=x2*c-w2*e;out[o+3]+=x2*e+w2*c}}
function gather(out,v,a,y){for(let d=0;d<D;d++){out[d]=v[y&M];y+=a}}
function turned(out,v,F,B){for(let h=0,o=0;h<H2;h+=2,o+=4){const c=F[h],s=F[h+1],c2=B[h],s2=B[h+1],x=v[o],w=v[o+1],x2=v[o+2],w2=v[o+3];out[o]+=x*c-w*s;out[o+1]+=x*s+w*c;out[o+2]+=x2*c2-w2*s2;out[o+3]+=x2*s2+w2*c2}}
function horner(acc,v,a,y,F){ // acc = R(1) acc + unit, on the odd pairs; even pairs plain add of R(i)
 for(let h=0,o=0;h<H2;h+=2,o+=4){const c=F[h],e=F[h+1],x=acc[o+2],w=acc[o+3];acc[o+2]=x*c-w*e+v[(y+2*a)&M];acc[o+3]=x*e+w*c+v[(y+3*a)&M];y=(y+4*a)&M}}
for(const[n,f]of Object.entries({head:()=>head(out,v,I),plain:()=>plain(out,v,77,13,F,B),gather:()=>gather(out,v,77,13),turned:()=>turned(out,v,F,B)})){for(let k=0;k<20000;k++)f();const t=performance.now();for(let k=0;k<100000;k++)f();console.log(n,((performance.now()-t)/100).toFixed(2),"µs")}
