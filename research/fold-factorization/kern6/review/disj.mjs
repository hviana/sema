const S="__LAB__/";const C6=await import(S+"kern6/corp6.mjs"),C=await import(S+"kern4/corpora.mjs");const dec=x=>new TextDecoder().decode(x);
const sents=raw=>[...new Set(raw.split(/(?<=[.!?:。])\s+|\n+/).map(x=>x.replace(/\s+/g," ").trim()).filter(x=>{const n=new TextEncoder().encode(x).length;return n>=40&&n<=160}))];
const old=new Map();for(const s of["dev","val","fin"])for(const k in C.TEXT[s])for(const x of sents(dec(C.text(s,k))))old.set(x,s+":"+k);
const seen=new Map();let r=20;
for(const k of C6.KINDS){const t=dec(C6.text("fin2",k)),u=sents(t);let o=0,c=0;for(const x of u){if(old.has(x))o++;if(seen.has(x))c++;seen.set(x,k)}const odd=u.filter(x=>/�/.test(x)).length;console.log(k,"bytes",C6.text("fin2",k).length,"sents",u.length,"in old corpora",o,"in earlier fin2",c,"bad utf8",odd);for(let i=0;i<4;i++)console.log("   ",u[Math.floor((i+.5)*u.length/4)])}
process.exit(0)
