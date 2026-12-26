// battery of a4 (same generator/seed stream) with extra models
process.env.SEMA_FOLD="band";
import {readFileSync} from "node:fs";
const S=(process.env.SEMA_LAB+"/");
let src=readFileSync(S+"kern3/a4.mjs","utf8").replace('import("./lib30.mjs")',`import("${S}kern3/lib30.mjs")`);
const extra=`
const EB=async(c)=>{const{Mind}=await import(S+c+"/dist/src/index.js");const{perceive}=await import(S+c+"/dist/src/mind/primitives.js");const m=new Mind({seed,store:undefined,...(D!==1024?{D}:{})});return{fold:b=>Float64Array.from(perceive(m,Uint8Array.from(b)).v)}};
const mix=(x)=>{x=Math.imul(x^x>>>16,0x45d9f3b);x=Math.imul(x^x>>>16,0x45d9f3b);return(x^x>>>16)>>>0};
const bag=(ks,win=0)=>({fold:b=>{const g=new Float64Array(D);for(const k of ks)for(let i=0;i<=b.length-k;i++){let h=k*7919;for(let j=0;j<k;j++)h=mix(h*31+b[i+j]+1);
 if(!win){for(let t=0;t<4;t++){const y=mix(h+t*0x9e3779b9);g[y%D]+=(y>>>20&1)?1:-1}}
 else {const y=mix(h+0x9e3779b9);g[(y%D)]+=(y>>>20&1)?1:-1;/* + two overlapping coarse position tags, linear interpolation, from both ends */
  for(const[o,e]of[[i,1],[b.length-k-i,2]]){const f=o/win,q=Math.floor(f),w=f-q;for(const[c,a]of[[q,Math.sqrt(1-w)],[q+1,Math.sqrt(w)]]){const z=mix(h+c*7001+e*131);g[z%D]+=((z>>>20&1)?1:-1)*a*win_w}}}}return g}});
const win_w=1;
F["bag3"]=bag([3]);F["bag4"]=bag([4]);F["bag2+3"]=bag([2,3]);F["bag3+pos64"]=bag([3],64);F["ctx0 (P, no rot)"]=new L.BandFold(D,V,seed,{k:3,theta:0});
delete F["P q4"];
if(D===1024){F["ENGINE base"]=await EB("base");F["ENGINE band"]=await EB("inv9")}
const only=process.argv[5];if(only)for(const k in F)if(!only.split(",").includes(k))delete F[k];
`;
src=src.replace("const R = rng(9100 + seed)",extra+"\nconst R = rng(9100 + seed)").replace("console.log(JSON.stringify(out));",`const K=Object.keys(Object.values(out)[0]);console.log(kind,D,seed);console.log("".padEnd(18)+K.map(k=>k.slice(0,9).padStart(10)).join(""));for(const m in out)console.log(m.padEnd(18)+K.map(k=>out[m][k].toFixed(2).padStart(10)).join(""));`);
import("node:fs").then(f=>{f.writeFileSync(S+"review3/_bat.mjs",src)});
