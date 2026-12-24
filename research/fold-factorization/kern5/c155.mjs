import fs from "fs";const S=(process.env.SEMA_LAB+"/");const src=fs.readFileSync(S+"base/test/155-the-relation-read-off-another-instance.test.mjs","utf8");
const which=process.argv[3];const i=src.indexOf('test("155.'+which+" "),j=src.indexOf('\ntest("',i+5);let body=src.slice(src.indexOf("{",i)+1,j<0?undefined:j).replace(/\}\);\s*(\/\*\*[\s\S]*)?$/,"");
const{Mind}=await import(S+process.argv[2]+"/dist/src/index.js");
const log=[];const assert=new Proxy({},{get:()=>(...a)=>{console.log("ASSERT",String(a[0]).slice(0,160),"|",String(a[1]).slice(0,80))}});
class M extends Mind{async respondText(q){const n=[];const a=await super.respondText(q,s=>{if(s.note)n.push((s.mechanism??[]).toString().slice(-60)+" — "+s.note)});console.log("Q",q,"→",a);if(process.env.V)console.log(n.filter(x=>/ground|slip|differently|refus|instance|bridge/.test(x)).slice(-14).map(x=>"   "+x.slice(0,230)).join("\n"));return a}}
const A=Object.getPrototypeOf(async()=>{}).constructor;await new A("Mind","assert","enc","dec","SQliteStore",body)(M,assert);process.exit(0)
