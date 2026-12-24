const {Alu,QueryParser}=await import("/home/user/sema/dist/src/alu/src/index.js");
const a=new Alu(),p=new QueryParser(a);const q=process.argv[2];const t=performance.now();const r=await p.parse(new TextEncoder().encode(q));console.log(JSON.stringify(q),(performance.now()-t).toFixed(0)+"ms",r.map(s=>[s.i,s.j,new TextDecoder().decode(s.bytes).slice(0,60)]));
