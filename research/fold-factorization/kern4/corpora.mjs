// External corpora, split BEFORE any choice: dev (exploration) | val (choosing between finalists) | fin (read once, at the end)
import{readFileSync,readdirSync}from"node:fs";const TS=new URL("../../../node_modules/typescript/lib/",import.meta.url).pathname;
const te=new TextEncoder(),rd=f=>readFileSync(f,"utf8"),J=(d,x,n=40)=>readdirSync(d).filter(f=>f.endsWith(x)).sort().slice(0,n).map(f=>rd(d+"/"+f)).join("\n");
const msg=l=>Object.values(JSON.parse(rd(TS+l+"/diagnosticMessages.generated.json"))).join(" ");const sq=s=>s.replace(/\s+/g," ");
export const TEXT={dev:{en:()=>sq(J("/usr/share/vim/vim91/doc","usr_41.txt")+J("/usr/share/vim/vim91/doc","ing.txt",9)),fr:()=>msg("fr"),es:()=>msg("es"),py:()=>J("/usr/lib/python3.12",".py",60)},
 val:{opticks:()=>sq(rd("/usr/local/go1.27.5/src/testdata/Isaac.Newton-Opticks.txt")),it:()=>msg("it"),ja:()=>msg("ja"),go:()=>J("/usr/local/go1.27.5/src/net/http",".go",30)},
 fin:{gfdl:()=>sq(rd("/usr/share/common-licenses/GFDL-1.3")+rd("/usr/share/common-licenses/MPL-2.0")+rd("/usr/share/common-licenses/Artistic")),de:()=>msg("de"),pt:()=>msg("pt-br"),ko:()=>msg("ko"),perl:()=>J("/usr/share/perl/5.38.2",".pm",60),cmake:()=>sq(J("/usr/share/cmake-3.28/Help/manual",".rst",20))}};
const cache={};export const text=(set,k)=>cache[set+k]??=te.encode(TEXT[set][k]());
export const rngs=(s)=>{let x=(s*2654435761+12345)>>>0;return()=>{x=(x+0x6D2B79F5)>>>0;let t=x;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}};
export const synth=(k,n,R)=>{const ri=m=>Math.floor(R()*m),G=()=>Math.sqrt(-2*Math.log(1-R()))*Math.cos(6.2831853*R()),A=(f)=>Uint8Array.from({length:n},(_,i)=>f(i));
 if(k==="random")return A(()=>ri(256));if(k==="dna")return A(()=>"ACGT".charCodeAt(ri(4)));if(k==="const"){const c=ri(256);return A(()=>c)}
 if(k.startsWith("per")){const p=+k.slice(3),c=Array.from({length:p},()=>ri(256));return A(i=>c[i%p])}
 if(k.startsWith("quasi")){const p=+k.slice(5),c=Array.from({length:p},()=>ri(256));return A(i=>R()<.03?ri(256):c[i%p])}
 if(k==="broken"){const o=[];while(o.length<n){const p=2+ri(30),c=Array.from({length:p},()=>ri(256));for(let i=0,m=20+ri(100);i<m;i++)o.push(c[i%p])}return Uint8Array.from(o.slice(0,n))}
 if(k==="fractal"){const a=ri(256),b=ri(256);return A(i=>{let x=i,s=0;while(x){s^=x&1;x>>=1}return s?a:b})}
 if(k==="ramp"){const a=ri(256),s=1+ri(3);return A(i=>(a+s*i)&255)}
 if(k==="sensor"){const a=60+ri(120),p=.02+R()*.2,q=R()*6;return A(i=>Math.max(0,Math.min(255,Math.round(a+40*Math.sin(p*i+q)+25*Math.sin(p*2.7*i)+3*G()))))}
 if(k==="image"){const w=20,g=[];const fx=R()*.3,fy=R()*.3,a=R()*6;return A(i=>{const x=i%w,y=Math.floor(i/w);return Math.round(128+80*Math.sin(fx*x+a)*Math.cos(fy*y+a)+4*G())&255})}
 const E=s=>te.encode(s).slice(0,n);
 if(k==="json")return E(Array.from({length:Math.ceil(n/50)},()=>`{"id": ${1000+ri(9000)}, "price": ${10+ri(90)}.${10+ri(90)}, "qty": ${10+ri(90)}, "code": "${ri(1e9).toString(36).padStart(6,"0").slice(0,6)}"}`).join("\n"));
 if(k==="csv")return E(Array.from({length:Math.ceil(n/20)},()=>`${1000+ri(9000)},${10+ri(90)}.${10+ri(90)},${100+ri(900)},${ri(1e9).toString(36).padStart(6,"0").slice(0,6)}`).join("\n"));throw k};
export const sample=(set,k,n,R)=>{for(const s of[set])if(TEXT[s][k]){const T=text(s,k),o=Math.floor(R()*(T.length-n));return T.slice(o,o+n)}return synth(k,n,R)};
