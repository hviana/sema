// E1: identical content, exactly m of the 5 path levels re-seated for EVERY byte (regular tree 4^5)
import {MECH,cosine,gen,rng,mean,P,NS} from "./lib.mjs";
const R=rng(5),L=5,A=4;const mk=(lev,map,at={i:0})=>lev===L?{i:at.i++}:{k:Array.from({length:A},()=>mk(lev+1,map,at)),s:map[lev]};
const base=Array.from({length:L},()=>[0,1,2,3]),alt=[4,5,6,7];
const sel={top:m=>[...Array(m).keys()],bottom:m=>[...Array(m).keys()].map(x=>L-1-x),random:m=>[...Array(L).keys()].sort(()=>R()-.5).slice(0,m)};
console.log("sim por m níveis divergentes (0..5); texto 1024 B");
for(const nm in MECH)for(const s in sel){if(/group|ring/.test(nm)&&s!=="top")continue;const row=[];for(let m=0;m<=L;m++){const c=[];for(let r=0;r<4;r++){const b=gen("uniform",A**L,R);const mp=base.map(x=>x);for(const l of sel[s](m))mp[l]=alt;c.push(cosine(MECH[nm](mk(0,base),b),MECH[nm](mk(0,mp),b)))}row.push(mean(c).toFixed(3))}console.log(nm.padEnd(12),s.padEnd(7),row.join("  "))}
