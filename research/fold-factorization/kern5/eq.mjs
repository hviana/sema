// composed fold == definition?   and cost
const S=(process.env.SEMA_LAB+"/");process.env.SEMA_FOLD="f7";
const o=await import("./definition.ts"),n=await import(S+"inv13/dist/src/position.js"),{rng}=await import(S+"base/dist/src/vec.js");
const fs=await import("fs");const D=+(process.argv[2]??1024);const r=rng(5);const vecs=Array.from({length:256},()=>{const v=new Float32Array(D);let q=0;for(let i=0;i<D;i++){v[i]=r()-.5;q+=v[i]**2}q=Math.sqrt(q);for(let i=0;i<D;i++)v[i]/=q;return v});n.registerAlphabet(vecs);
const cut=(b,arity)=>{let row=[...b].map(x=>vecs[x]);while(row.length>1){const nx=[];for(let i=0;i<row.length;){const k=Math.min(row.length-i,2+Math.floor(r()*arity));nx.push(k===1?row[i]:n.joinRow(D,row.slice(i,i+k)));i+=k}row=nx}return row[0]};
const txt=fs.readFileSync(S+"base/docs/PHILOSOPHY.md");const gen={text:L=>txt.subarray(3000,3000+L),per8:L=>Uint8Array.from({length:L},(_,i)=>"abcdefgh".charCodeAt(i%8)),const:L=>new Uint8Array(L).fill(65),rand:L=>Uint8Array.from({length:L},()=>r()*256)};
for(const k in gen)for(const L of[1,2,3,4,5,9,40,300,2000]){const b=gen[k](L),d=o.foldBytes(D,vecs,b),c=cut(b,9),f=n.foldBytes(D,vecs,b);let e=0,e2=0,m=0;for(let i=0;i<D;i++){e+=(d[i]-c[i])**2;e2+=(d[i]-f[i])**2;m+=d[i]**2}if(L===1){console.log(k,L);continue}console.log(k,L,"erro relativo árvore",Math.sqrt(e/m).toExponential(1),"plano",Math.sqrt(e2/m).toExponential(1))}
