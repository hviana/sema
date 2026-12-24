// HELD-OUT VALIDATION. node a4.mjs <seed> <D> <kind>: seeds and kinds not used while exploring; hard negatives; n=400
const S = (process.env.SEMA_LAB+"/");
const { readFileSync, readdirSync } = await import("node:fs");
const L = await import((process.env.SEMA_LAB+"/kern3/lib30.mjs"));
const { rng, TreeFold, PlaneFold, alphabet } = L;
const seed = +process.argv[2], D = +process.argv[3], kind = process.argv[4], n = 400;
const V = D >= 257 ? alphabet(D, seed) : new L.Alphabet(seed, D, { roughness: .65, seedMask: 0xa1fa17 }).vecs;
const ks = (...t) => (l) => t.findIndex((x) => l < x) + 1;
const kOf = ks(0, 16, 128, 1e9);
const F = {
  "HEAD+H": new TreeFold(D, V, seed, () => null),
  "P q4": new PlaneFold(D, V, seed, { lo: 4, hi: 1024, kOf, q: 4 }),
  "P q8": new PlaneFold(D, V, seed, { lo: 4, hi: 1024, kOf, q: 8 }),
};

const EB=async(c)=>{const{Mind}=await import(S+c+"/dist/src/index.js");const{perceive}=await import(S+c+"/dist/src/mind/primitives.js");const m=new Mind({seed,store:undefined,...(D!==1024?{D}:{})});return{fold:b=>Float64Array.from(perceive(m,Uint8Array.from(b)).v)}};
const mix=(x)=>{x=Math.imul(x^x>>>16,0x45d9f3b);x=Math.imul(x^x>>>16,0x45d9f3b);return(x^x>>>16)>>>0};
const bag=(ks,win=0)=>({fold:b=>{const g=new Float64Array(D);for(const k of ks)for(let i=0;i<=b.length-k;i++){let h=k*7919;for(let j=0;j<k;j++)h=mix(h*31+b[i+j]+1);
 if(!win){for(let t=0;t<4;t++){const y=mix(h+t*0x9e3779b9);g[y%D]+=(y>>>20&1)?1:-1}}
 else {const y=mix(h+0x9e3779b9);g[(y%D)]+=(y>>>20&1)?1:-1;/* + two overlapping coarse position tags, linear interpolation, from both ends */
  for(const[o,e]of[[i,1],[b.length-k-i,2]]){const f=o/win,q=Math.floor(f),w=f-q;for(const[c,a]of[[q,Math.sqrt(1-w)],[q+1,Math.sqrt(w)]]){const z=mix(h+c*7001+e*131);g[z%D]+=((z>>>20&1)?1:-1)*a*win_w}}}}return g}});
const win_w=1;
F["bag3"]=bag([3]);F["bag4"]=bag([4]);F["bag2+3"]=bag([2,3]);F["bag3+pos64"]=bag([3],64);F["ctx0 (P, no rot)"]=new L.BandFold(D,V,seed,{k:3,theta:0});
delete F["P q4"];
if(D===1024){F["ENGINE base"]=await EB("base");F["ENGINE band"]=await EB("inv9")}
const only=process.argv[5];if(only)for(const k in F)if(!only.split(",").includes(k))delete F[k];

const R = rng(9100 + seed), ri = (k) => Math.floor(R() * k);
const G = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.2831853 * R());
const cat = (...x) => Uint8Array.from(x.flatMap((y) => [...y]));
const code = () => {
  const dir = S + "base/src/mind/";
  const all = readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(dir + f, "utf8")).join("\n");
  return new TextEncoder().encode(all.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n"));
};
const T = kind === "code" ? code() : null;
const gens = {
  code: () => { const o = ri(T.length - n); return T.slice(o, o + n); },
  random: () => Uint8Array.from({ length: n }, () => ri(256)),
  sensor: () => { const a = 60 + ri(120), p = .02 + R() * .2, q = R() * 6; return Uint8Array.from({ length: n }, (_, i) => Math.max(0, Math.min(255, Math.round(a + 40 * Math.sin(p * i + q) + 25 * Math.sin(p * 2.7 * i) + 3 * G())))); },
  dna: () => Uint8Array.from({ length: n }, () => "ACGT".charCodeAt(ri(4))),
  records: () => { const t = ri(256); return Uint8Array.from({ length: n }, (_, i) => i % 16 === 0 ? t : i % 16 < 4 ? 0 : (i % 4) * 17 + ri(32)); },
  walk: () => { let x = ri(256); return Uint8Array.from({ length: n }, () => x = (x + ri(7) - 3) & 255); },
};
const N = 150, Q = 24, h = n >> 1, w = n >> 3;
const docs = Array.from({ length: N }, gens[kind]);
const other = () => docs[Q + ri(N - Q)];
const rb = () => other()[ri(n)];
const shuf = (b) => { const k = []; for (let i = 0; i < n; i += w) k.push(b.slice(i, i + w)); for (let i = k.length - 1; i > 0; i--) { const j = ri(i + 1); [k[i], k[j]] = [k[j], k[i]]; } return cat(...k); };
const swap = (b) => cat(b.slice(h), b.slice(0, h));
const hard = [swap, shuf, (b) => cat(b.slice(0, h), other().slice(h)), (b) => cat(other().slice(0, h), b.slice(h)), (b) => b.map((x) => R() < .3 ? rb() : x)];
const all = [...docs];
for (let q = 0; q < Q; q++) for (const f of hard) all.push(f(docs[q]));
const X = {
  sub5: (b) => b.map((x) => R() < .05 ? rb() : x),
  sub20: (b) => b.map((x) => R() < .2 ? rb() : x),
  "+-1em5%": (b) => b.map((x) => R() < .05 ? (x + 1) & 255 : x),
  "+1tudo": (b) => b.map((x) => (x + 1) & 255),
  ins5: (b) => { const c = [...b]; for (let i = 0; i < 5; i++) c.splice(ri(c.length), 0, rb()); return Uint8Array.from(c); },
  pre10: (b) => cat(other().slice(0, n / 10), b),
  corta30: (b) => b.slice(n * .3 | 0),
  meio60: (b) => b.slice(n * .2 | 0, n * .8 | 0),
  metades: swap,
  emb8: shuf,
};
const nz = (v) => { const q = Math.hypot(...v); return Float32Array.from(v, (x) => x / (q || 1)); };
const dot = (a, b) => { let s = 0; for (let d = 0; d < D; d++) s += a[d] * b[d]; return s; };
const queries = Object.fromEntries(Object.entries(X).map(([k, f]) => [k, docs.slice(0, Q).map((b) => f(b))]));
const out = {};
for (const m in F) {
  const o = out[m] = {}, f = (b) => nz(F[m].fold(b)), g = all.map(f);
  for (const k in queries) {
    let s = 0, r = 0;
    queries[k].forEach((b, q) => { const y = f(b), t = dot(y, g[q]); s += t; let c = 0; for (let i = 0; i < g.length && !c; i++) if (i !== q && dot(y, g[i]) >= t) c = 1; if (!c) r++; });
    o[k] = s / Q;
    if (k !== "metades" && k !== "emb8") o[k + "@1"] = r / Q;
  }
  let s = 0, mx = 0, c = 0;
  for (let i = Q; i < N; i++) for (let j = i + 1; j < N; j++) { const x = dot(g[i], g[j]); s += x * x; mx = Math.max(mx, x); c++; }
  o["rms.D"] = Math.sqrt(s / c * D); o.max = mx;
  o.norma = docs.slice(0, Q).reduce((a, b) => a + Math.hypot(...F[m].fold(b)), 0) / Q / Math.sqrt(n);
}
const K=Object.keys(Object.values(out)[0]);console.log(kind,D,seed);console.log("".padEnd(18)+K.map(k=>k.slice(0,9).padStart(10)).join(""));for(const m in out)console.log(m.padEnd(18)+K.map(k=>out[m][k].toFixed(2).padStart(10)).join(""));
process.exit(0);
