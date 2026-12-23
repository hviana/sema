import {MECH3 as MECH,cosine,gen,rng,mean,build,cutsOf,semaTree,paths,height,D} from "./lib.mjs";
const kind=process.argv[2],n=+process.argv[3],M=+(process.argv[4]??10);const R=rng(17);const ri=k=>Math.floor(R()*k);
const lvl=()=>{let l=0;while(R()<.25)l++;return l};const J=(cs,p,mode)=>{let o=[];for(const x of cs){if(R()<p){if(mode==="move")o.push({...x,c:x.c+(R()<.5?-1:1)});else if(mode==="relevel")o.push({...x,l:lvl(),r:ri(2**32)})}else o.push(x)}
 if(mode==="redraw")for(let i=0;i<Math.round(cs.length*p);i++)o.push({c:1+ri(n-1),l:lvl(),r:ri(2**32)});o.sort((a,b)=>a.c-b.c);return o.filter((x,i)=>!i||x.c>o[i-1].c)};
const indep=()=>{const o=[];let c=0;while((c+=3+ri(5))<n)o.push({c,l:lvl(),r:ri(2**32)});return o};
// mean number of divergent levels: edit distance between seat paths
const ed=(a,b)=>{const d=Array.from({length:a.length+1},(_,i)=>[i,...Array(b.length).fill(0)]);for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]!==b[j-1]?1:0));return d[a.length][b.length]};
const TP={"1 corte movido":cs=>{const o=cs.map(x=>({...x}));const i=ri(o.length);o[i].c+=1;return o},"1 corte some":cs=>{const i=ri(cs.length);return cs.filter((_,j)=>j!==i)},"10% re-nível":cs=>J(cs,.1,"relevel"),"10% redraw":cs=>J(cs,.1,"redraw"),"33% redraw":cs=>J(cs,.33,"redraw"),"independente":()=>indep()};
const B=Array.from({length:M},()=>gen(kind,n,R)),C=B.map(cutsOf),T=C.map((c,i)=>build(n,c));
const G={};for(const m in MECH)G[m]=B.map((b,i)=>MECH[m](T[i],b));
const nrm=v=>Math.sqrt(v.reduce((s,x)=>s+x*x,0));
console.log(`\n### ${kind} ${n}B  M=${M}`);
const TPt={};for(const t in TP){TPt[t]=C.map(c=>build(n,TP[t](c)))}
console.log("A) conteúdo idêntico, árvore perturbada".padEnd(14)+"\n"+"níveis divergentes/byte".padEnd(26)+Object.keys(TP).map(t=>mean(TPt[t].map((x,i)=>{const a=paths(T[i]),b=paths(x);return mean(a.map((p,j)=>ed(p,b[j])))})).toFixed(2).padStart(15)).join(""));
console.log("".padEnd(26)+Object.keys(TP).map(t=>t.padStart(15)).join(""));
for(const m in MECH)console.log(m.padEnd(26)+Object.keys(TP).map(t=>mean(TPt[t].map((x,i)=>cosine(G[m][i],MECH[m](x,B[i])))).toFixed(3).padStart(15)).join(""));
// B) different content, each folded by its own (Sema) tree
const cat=(...x)=>{const o=new Uint8Array(x.reduce((s,y)=>s+y.length,0));let k=0;for(const y of x){o.set(y,k);k+=y.length}return o};
const CT={sub1:b=>{const c=b.slice();c[ri(n)]=b[ri(n)];return c},sub5p:b=>b.map(x=>R()<.05?b[ri(n)]:x),ins1:b=>{const p=ri(n);return cat(b.slice(0,p),b.slice(ri(n)).slice(0,1),b.slice(p))},ins5:b=>{let c=b;for(let i=0;i<5;i++){const p=ri(n);c=cat(c.slice(0,p),b.slice(i,i+1),c.slice(p))}return c},pre16:b=>cat(gen(kind,16,R),b),
 "|swap½":b=>cat(b.slice(n>>1),b.slice(0,n>>1)),"|emb16":b=>{const k=[];for(let i=0;i<n;i+=16)k.push(b.slice(i,i+16));k.sort(()=>R()-.5);return cat(...k)},"|emb1":b=>b.slice().sort(()=>R()-.5),"|rev":b=>b.slice().reverse(),"|dobro":b=>cat(b,b)};
console.log("B) conteúdo alterado, árvore própria ( | = deve ser DIFERENTE )\n"+"".padEnd(26)+[...Object.keys(CT),"|alheio","±dp","d'1cut","d'33%","d'sub5p","d'ins5","d'pre16","|v|/√n"].map(t=>t.padStart(9)).join(""));
const sd=u=>{const a=mean(u);return Math.sqrt(mean(u.map(x=>(x-a)**2)))};const dp=(m,u)=>{const f=x=>(x-mean(u))/sd(u);return[...['1 corte some','33% redraw'].map(t=>f(mean(TPt[t].map((x,i)=>cosine(G[m][i],MECH[m](x,B[i])))))),...['sub5p','ins5','pre16'].map(t=>f(mean(X[t].map(([c,t2],i)=>cosine(G[m][i],MECH[m](t2,c))))))]};const X={};for(const t in CT)X[t]=B.map(b=>{const c=Uint8Array.from(CT[t](b));return[c,semaTree(c)]});
for(const m in MECH){const u=[];for(let i=0;i<M;i++)for(let j=i+1;j<M;j++)u.push(cosine(G[m][i],G[m][j]));
 console.log(m.padEnd(26)+[...Object.keys(CT).map(t=>mean(X[t].map(([c,t2],i)=>cosine(G[m][i],MECH[m](t2,c))))),mean(u),sd(u),...dp(m,u),mean(G[m].map(nrm))/Math.sqrt(n)].map(x=>x.toFixed(3).padStart(9)).join(""))}
