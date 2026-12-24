// writes the job lists of the frozen final evaluation (NOVELTY.md section 6)
import{writeFileSync as w}from"node:fs";const d=process.argv[2];
const S={A:"0 - x base",B:"1 - x baseT",C:"1 - x baseT",D:"0 f7 inv inv15",E:"1 f7 x inv13",F:"1 f7 inv inv15"};
const j=(t,k,s,dd)=>`${t}${dd?"d":""} ${S[t]} ${/:/.test(k)?"fin2":"dev"} ${k} ${s} ${t==="C"?"ngram":"-"} ${dd?"-":"nodedup"}`;
const T=["coreutils","gnupg","perldiag","changes","gospec","ru","vi","el"],o={short:[],synth:[],none:[]};
for(const s of[21,22])for(const k of T){for(const t of"ABCDEF")o.short.push(j(t,"short:"+k,s));for(const t of"ACF")o.short.push(j(t,"short:"+k,s,1));for(const t of"ABCDF")o.none.push(j(t,"none:"+k,s))}
for(const s of[21,22,23,24,25,26])for(const k of["bits","dna"])for(const t of"ABCDEF")o.synth.push(j(t,k,s));
for(const s of[21,22,23])for(const k of["rec","phrase","sig","grid","rel"])for(const t of"ABCDEF")o.synth.push(j(t,k,s));
for(const k in o)w(`${d}/fin-${k}.jobs`,o[k].join("\n")+"\n"),console.log(k,o[k].length);
