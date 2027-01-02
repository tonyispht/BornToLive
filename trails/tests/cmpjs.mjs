// cmpjs.mjs <a.js> <b.js>: compares two modules piece by piece (every top-level function, variable and class by name), whatever their order
import { parse } from '/home/claude/wtest/node_modules/acorn/dist/acorn.mjs';
import fs from 'node:fs';
const load = (f) => { const t = fs.readFileSync(f, 'utf8'), ast = parse(t, { ecmaVersion: 'latest', sourceType: 'module' }), m = new Map(); const put = (k, v) => { while (m.has(k)) k += '#again'; m.set(k, v); };
  for (const n of ast.body) {
    if (n.type === 'FunctionDeclaration') put('function ' + n.id.name, t.slice(n.start, n.end));
    else if (n.type === 'VariableDeclaration') for (const d of n.declarations) put('var ' + t.slice(d.id.start, d.id.end), d.init ? t.slice(d.init.start, d.init.end) : '');
    else if (n.type === 'ClassDeclaration') put('class ' + n.id.name, t.slice(n.start, n.end));
    else put(n.type + ' ' + t.slice(n.start, Math.min(n.end, n.start + 50)), t.slice(n.start, n.end));
  } return m; };
const [fa, fb] = process.argv.slice(2), A = load(fa), B = load(fb), onlyA = [...A.keys()].filter((k) => !B.has(k)), onlyB = [...B.keys()].filter((k) => !A.has(k)), diff = [...A.keys()].filter((k) => B.has(k) && A.get(k) !== B.get(k));
console.log(`pieces: ${A.size} / ${B.size}; only in the first: ${onlyA.length}; only in the second: ${onlyB.length}; different: ${diff.length}`);
const show = (s, i) => s.slice(Math.max(0, i - 70), i + 150).replace(/\n/g, '⏎');
for (const k of onlyA) console.log('ONLY FIRST  ', k, '=', A.get(k).slice(0, 160));
for (const k of onlyB) console.log('ONLY SECOND ', k, '=', B.get(k).slice(0, 160));
for (const k of diff) { const a = A.get(k), b = B.get(k); let i = 0; while (i < a.length && a[i] === b[i]) i++; console.log(`DIFFERENT    ${k} (${a.length} / ${b.length} chars), from char ${i}:\n   first : ${show(a, i)}\n   second: ${show(b, i)}`); }
