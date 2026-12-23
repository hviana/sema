import {al,D,BL,gen,rng} from "./lib5.mjs";const V=al.vecs;const b=gen("text",40000,rng(8)),h=new Float64Array(256);for(const x of b)h[x]+=1/b.length;
const e=(s,n,w)=>{let t=0;for(let x=0;x<256;x++){let q=0;for(let d=s;d<s+n;d++)q+=V[x][d];t+=w(x)*q}return t*t/n};
console.log("energia da média do texto na direção constante: D inteiro",e(0,D,x=>h[x]).toExponential(2),"| blocos",BL.map(B=>e(B.s,B.n,x=>h[x]).toExponential(2)).join(" "));
let a=0,bb=BL.map(()=>0);for(let x=0;x<256;x++){a+=e(0,D,y=>+(y===x))/256;BL.forEach((B,i)=>bb[i]+=e(B.s,B.n,y=>+(y===x))/256)}console.log("por byte: D",a.toExponential(2),"blocos",bb.map(x=>x.toExponential(2)).join(" "))
