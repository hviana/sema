// beyond 65,536 occurrences: the implemented counter (Uint16) and phase table (65,536).  F7 only, const input.
import*as F4 from"../kern4/fold4.mjs";import{Fold7}from"../kern4/fold7.mjs";import{Fold10,pw}from"./fold10.mjs";
const D=1024,seed=5,V=F4.alphabet(D,seed),{dot,norm}=F4;const F=new Fold7(D,V,seed),G=new Fold10(D,V,seed,{wf:pw(184,.5)});const u=norm(V[7])**2;
class F16 extends Fold7{counts(b){return super.counts(b).map(o=>Int32Array.from(o,x=>x&65535))}}const Fw=new F16(D,V,seed);
const n=+process.argv[2],b=new Uint8Array(n).fill(97);const a=F.fold(b),w=Fw.fold(b),h=G.fold(b);const x=Uint8Array.from(b);x[8]^=85;const aw=Fw.fold(x);
console.log("const n",n,"F7 norm²/n: count 32 bits",(norm(a)**2/u/n).toFixed(2),"16 bits (engine)",(norm(w)**2/u/n).toFixed(2),"cos(32,16)",(dot(a,w)/norm(a)/norm(w)).toFixed(6),"| one edit at 8: cos",(dot(w,aw)/norm(w)/norm(aw)).toFixed(3),"| F10 norm²/n",(norm(h)**2/u/n).toFixed(3));process.exit(0)
