// A setup step started by a request that was cut off must not break everybody after it: remember only "done", never the unfinished promise.
// node ready.mjs <worker file> [--write]   Works on the source and on the minified live code.
import fs from 'node:fs';
export function fix(c) {
  const n = {};
  for (const [v] of new Set([...c.matchAll(/(?<![\w])(saver|base|stats|board|reports|donors)Ready(?= ?= ?null;)/g)].map((m) => m[0])).entries()) {
    const one = (re, to) => { const k = [...c.matchAll(re)].length; if (k) c = c.replace(re, to); return k; };
    const end = one(new RegExp(`\\.catch\\(\\(?e\\)? ?=> ?\\{ ?(?:throw ${v}=null,e|${v} = null; throw e;) ?\\}\\)`, 'g'), () => `.then(() => { ${v} = true; })`);
    const a = one(new RegExp(`${v} ?\\|\\|= ?env\\.DB\\.batch`, 'g'), () => `${v} || env.DB.batch`);
    const b = one(new RegExp(`${v}\\|\\|\\(${v}=env\\.DB\\.batch`, 'g'), () => `${v}||(env.DB.batch`);
    const d = one(new RegExp(`(?<=if \\(!${v}\\) \\{\\s*)${v} = env\\.DB\\.batch`, 'g'), () => 'return env.DB.batch');
    const tail = b ? one(new RegExp(`(?<=${v} = true; \\}\\)\\)),${v}\\}`, 'g'), () => '}') : 0;
    if (end !== 1 || a + b + d !== 1 || (b && tail !== 1)) throw Error(`${v}: ${[end, a, b, d, tail]}`);
    n[v] = a ? 'a' : b ? 'b' : 'd';
  }
  return [c, n];
}
if (process.argv[1].endsWith('ready.mjs')) for (const f of process.argv.slice(2).filter((x) => x[0] !== '-')) { const [c, n] = fix(fs.readFileSync(f, 'utf8')); console.log(f.split('/').slice(-3).join('/'), n); if (process.argv.includes('--write')) fs.writeFileSync(f, c); }
