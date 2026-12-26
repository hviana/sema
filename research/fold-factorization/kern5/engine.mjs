// whole-engine cost: ingestion, questions, file size.  engine.mjs <copy>
const S=(process.env.SEMA_LAB+"/");const B=S+process.argv[2]+"/dist/src/";const{Mind}=await import(B+"index.js");const{SQliteStore}=await import(B+"store-sqlite.js");const fs=await import("fs"),os=await import("os");
const t=["PHILOSOPHY.md","INDEX.md"].map(f=>fs.readFileSync(S+"base/docs/"+f,"utf8")).join("\n").split(/(?<=[.:;])\s+/).map(x=>x.replace(/\s+/g," ").trim()).filter(x=>x.length>30&&x.length<400);
const items=[];for(let i=0;i+1<t.length&&items.length<400;i+=2)items.push([t[i],t[i+1]]);
const dir=fs.mkdtempSync(os.tmpdir()+"/eng-");const m=new Mind({seed:7,store:new SQliteStore({path:dir+"/s"})});
let a=performance.now();for(const x of items)await m.ingest([x]);const ing=performance.now()-a,by=items.flat().reduce((s,x)=>s+x.length,0);
a=performance.now();let n=0;const lat=[];for(let i=0;i<items.length;i+=10){const q=items[i][0];for(const z of[q,q.slice(0,q.length*.8|0)]){const u=performance.now();await m.respondText(z);lat.push(performance.now()-u);n++}}lat.sort((x,y)=>x-y);
await m.store.close();const size=fs.readdirSync(dir).reduce((s,f)=>s+fs.statSync(dir+"/"+f).size,0);fs.rmSync(dir,{recursive:true});
console.log(process.argv[2].padEnd(6),items.length,"pares",by,"B | ingestão",(by/ing).toFixed(1),"KB/s | pergunta mediana",lat[lat.length>>1].toFixed(1),"p90",lat[lat.length*.9|0].toFixed(1),"ms | disco",(size/1024|0),"KB | RSS",process.memoryUsage().rss>>20,"MB");process.exit(0)
