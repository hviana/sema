// FACTORISATION TEST. For every parent T and child C (a contiguous run of cells), is there ONE R with P_T(i)=R·P_C(i) for all bytes i of C?
// Equivalent (lemma): P_T(i)P_C(i)^{-1} is the same permutation for all i.  Reported: share of coordinates on which that quotient agrees with its modal value.
const S=(process.env.SEMA_LAB+"/");const{Tiled,cellsHead,te}=await import("./lib9.mjs");const L=await import("./lib.mjs");const{makeKeyring,rng}=await import(S+"inv/dist/src/vec.js");const D=1024,R=rng(3),ri=k=>Math.floor(R()*k);
const inv=t=>{const o=new Uint32Array(D);for(let d=0;d<D;d++)o[t[d]]=d;return o};
// tables: out[d]=v[t[d]]; P_T=R·P_C  <=>  tT[d]=tC[r[d]] -> r = tC^{-1}∘tT
const quot=(tT,tC)=>{const i=inv(tC);return tT.map(x=>i[x])};
const agree=(tabsT,tabsC)=>{const qs=tabsT.map((t,k)=>quot(t,tabsC[k]));let ok=0;const all=qs.every(q=>q.every((x,d)=>x===qs[0][d]));for(let d=0;d<D;d++){const m=new Map();let b=0;for(const q of qs){const c=(m.get(q[d])??0)+1;m.set(q[d],c);if(c>b)b=c}ok+=b/qs.length}return[all,ok/D]};
const tl=new Tiled(D),tln=new Tiled(D,{name:false});
// real tree paths of HEAD-like composition
const pathTab=(p)=>{let t=Uint32Array.from({length:D},(_,i)=>i);for(const s of [...p].reverse()){const q=L.P[s];t=Uint32Array.from({length:D},(_,d)=>t[q[d]])}return t};
// homomorphic counter
const cyc=n=>{const p=makeKeyring(n,1,rng(8))[0].fwd;const f=new Uint32Array(n);for(let k=0;k<n;k++)f[p[k]]=p[(k+1)%n];return f};const C1=cyc(D);const pw=[Uint32Array.from({length:D},(_,i)=>i)];while(pw.length<900){const q=pw[pw.length-1];pw.push(Uint32Array.from({length:D},(_,d)=>q[C1[d]]))}
const leaf=(b,a,e,i,nm)=>{const s=te(i-a,e-a);const[p,q]=tl.leafPerm(s,nm?nm:5);return Uint32Array.from({length:D},(_,d)=>p[q[d]])};
const res={};const add=(k,a)=>{(res[k]??=[]).push(a)};
for(let r=0;r<12;r++){const b=L.gen("text",600,R),cells=cellsHead(b),n=b.length;const a=1+ri(cells.length-20),k=6+ri(12);const x=cells[a],y=cells[a+k];const C=b.slice(x,y),cc=cells.slice(a,a+k).map(z=>z-x);const is=[];for(let i=x+8;i<y-8;i+=3)is.push(i);
 add("ladrilhos (duas pontas, com âncora)",agree(is.map(i=>tl.table(b,i,cells)),is.map(i=>tl.table(C,i-x,cc))));
 add("ladrilhos sem âncora",agree(is.map(i=>tln.table(b,i,cells)),is.map(i=>tln.table(C,i-x,cc))));
 // one-ended tiles, aligned / misaligned offsets
 const one=(T,c)=>{const t=new Uint32Array(D);T.g.forEach((g,q)=>{const[u,v]=T.posPerm(q,c);for(let d=0;d<g.n;d++)t[g.s+d]=g.s+u[v[d]]});return t};const cs=Array.from({length:k},(_,c)=>c);
 for(const o of[64,a])add(o===64?"ladrilhos 1 ponta, deslocamento 64 (múltiplo das larguras)":"ladrilhos 1 ponta, deslocamento qualquer",agree(cs.map(c=>one(tln,c+o)),cs.map(c=>one(tln,c))));
 add("potências R^c (homomorfismo)",agree(cs.map(c=>pw[c+a]),cs.map(c=>pw[c])));
 const t=L.build(n,L.cutsOf(b)),node=(function f(z){if(!z.k)return null;const c=z.k.find(w=>w.k&&w.k.some(q=>q.k));return c??null})(t);if(node){const lv=[];const w=(z,p)=>{if(!z.k){lv.push([z.i,p]);return}z.k.forEach((c,j)=>w(c,[...p,L.seat(z.k.length,j)]))};w(node,[]);const pt=L.paths(t);const sel=lv.filter((_,i)=>i%5===0);add("HEAD (caminho de assentos)",agree(sel.map(([i])=>pathTab(pt[i])),sel.map(([,p])=>pathTab(p))))}}
console.log("FATORAÇÃO".padEnd(62),"exata?   coordenadas em acordo");for(const k in res)console.log(k.padEnd(62),`${res[k].filter(x=>x[0]).length}/${res[k].length}`.padStart(6),(res[k].reduce((s,x)=>s+x[1],0)/res[k].length).toFixed(3).padStart(10));
// per width: where the violation lives (carry of floor)
console.log("\nOnde a violação mora — ladrilhos de 1 ponta, 12 células, deslocamento o=1..64: acordo por largura (previsto: 1 - fração de fronteiras que mudam de lugar)");
const line=[];for(const w of[1,4,16,64]){let same=0,tot=0;for(let o=1;o<=64;o++)for(let f=0;f<w;f+=Math.max(1,w/8))for(let c=0;c<11;c++){const s=Math.floor((c+f)/w)===Math.floor((c+1+f)/w),t=Math.floor((c+o+f)/w)===Math.floor((c+1+o+f)/w);same+=s===t;tot++}line.push(`largura ${w}: ${(same/tot).toFixed(3)}`)}console.log("pares vizinhos cuja relação (mesmo ladrilho?) sobrevive ao encaixe:",line.join("  "));
// THEOREM check: kappa(t)=fix(R^t)/D >= fix(R)/D for any permutation; best decreasing kernel?
console.log("\nκ(t)=pontos fixos de R^t / D, para permutações com frações escolhidas de pontos fixos");for(const f of[0,.25,.5,.75]){const m=Math.floor(D*f);const c=cyc(D-m),t=Uint32Array.from({length:D},(_,d)=>d<m?d:m+c[d-m]);let q=Uint32Array.from({length:D},(_,i)=>i);const o=[];for(let k=1;k<=64;k++){q=Uint32Array.from({length:D},(_,d)=>q[t[d]]);if([1,2,4,16,64].includes(k)){let z=0;for(let d=0;d<D;d++)z+=q[d]===d;o.push((z/D).toFixed(2))}}console.log(`fixos ${f}:  t=1,2,4,16,64 →`,o.join(" "))}
