import { readFileSync } from "node:fs";
const R = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f)));
const K = Object.keys(Object.values(R[0])[0]);
console.log("".padEnd(10) + K.map((k) => k.slice(0, 9).padStart(10)).join(""));
for (const m in R[0]) console.log(m.padEnd(10) + K.map((k) => (R.reduce((s, r) => s + r[m][k], 0) / R.length).toFixed(2).padStart(10)).join(""));
