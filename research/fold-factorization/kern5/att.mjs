// roots of the climb: att.mjs <copy> <case>
const S=(process.env.SEMA_LAB+"/");const{Mind}=await import(S+process.argv[2]+"/dist/src/index.js");const{SQliteStore}=await import(S+process.argv[2]+"/dist/src/store-sqlite.js");
const C=[["greet","reply-greet"],["red","is a color"],["blue","is a color"],["circle","is a shape"],["square","is a shape"],["red circle","answer alpha"],["red square","answer beta"],["blue circle","answer gamma"],["blue square","answer delta"]];
const m=new Mind({seed:1,store:new SQliteStore({path:":memory:"})});await m.ingest(C);const T=x=>new TextDecoder().decode(x);let tr;const q=new TextEncoder().encode("greet reply-greet then red then circle");const a=await m.climbAttention(q,24);
console.log(process.argv[2],a.map(r=>`${JSON.stringify(T(m.store.bytesPrefix(r.anchor,99)))} idf ${r.idfVote.toFixed(2)} indep ${r.independent?.toFixed(2)} [${r.start},${r.end})`).join(" | "));process.exit(0)
