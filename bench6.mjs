// A2 refinements with rope flattening forced inside the timed region.
import { readFileSync } from 'node:fs';
const KIT = process.env.HOME + '/makefun/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit';
const practiceText = readFileSync(KIT + '/examples/input/p1-practice.in', 'utf8');
const practiceOut = readFileSync(KIT + '/examples/reference/p1-practice.out', 'utf8');

let seed = 987654;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function ri(n) { return Math.floor(rnd() * n); }
const log = [];
for (let i = 0; i < 5000; i++) log.push({ ts: '2026-12-15T00:00:00Z', level: 'info', msg: 'event ' + i + (i % 97 === 0 ? '\nsecond line, with comma' : ''), svc: 'api', ctx: { req: 'r' + i, user: { id: i, name: 'u' + i } } });
const wide = [];
for (let i = 0; i < 1100; i++) { const r = {}; for (let j = 0; j < 6; j++) r['g' + ri(40)] = { ['f' + ri(30)]: ri(1000) }; wide.push(r); }
const arr = [];
for (let i = 0; i < 400; i++) arr.push({ nums: Array.from({ length: 200 }, () => ri(10000)), strs: Array.from({ length: 50 }, () => 's' + ri(100)), objs: [{ k: 'v', n: null, a: [1, 2] }], one: [7], empty: [] });
const deep = [];
for (let i = 0; i < 1100; i++) { let o = { leaf: i, s: 'x' }; for (let d = 0; d < 28; d++) o = { n: o, v: d }; deep.push(o); }
const text = [];
for (let i = 0; i < 2500; i++) text.push({ a: 'x,y "q"\nline\r\n' + i, b: '  pad ' + i, c: 'é😀'.repeat(5), d: i % 3 ? 'plain' : '"' });
const nums = [];
for (let i = 0; i < 2400; i++) nums.push({ g: { a: ri(100000), b: rnd() * 1000, c: 1e21, d: true, e: null, f: [1, 2, 3] }, h: { x: ri(10), y: -2.5 } });
const CASES = { practice: practiceText, log: JSON.stringify(log), wide: JSON.stringify(wide), arrays: JSON.stringify(arr), deep: JSON.stringify(deep), text: JSON.stringify(text), nums: JSON.stringify(nums) };

function fmtStr(s) {
  const q = s.indexOf('"');
  if (q < 0 && s.indexOf(',') < 0 && s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
  return q < 0 ? '"' + s + '"' : '"' + s.replaceAll('"', '""') + '"';
}
function fmtArray(a) {
  const t = JSON.stringify(a);
  const ci = t.indexOf(',');
  const qi = t.indexOf('"');
  if (ci < 0 && qi < 0) return t;
  return qi < 0 ? '"' + t + '"' : '"' + t.replaceAll('"', '""') + '"';
}

function makeRun(opts) {
  const { walkMode = 'keys', hybrid = false, combined = false, parallel = false, chunked = false } = opts;
  return function run(textIn) {
    const rows = JSON.parse(textIn);
    const names = [];
    const colByName = Object.create(null);
    const root = { c: -1, k: Object.create(null), n: '' };
    function columnOf(node) {
      let idx = colByName[node.n];
      if (idx === undefined) { idx = names.length; names.push(node.n); colByName[node.n] = idx; }
      node.c = idx;
      return idx;
    }
    function walkKeys(obj, node, pairs) {
      const keys = Object.keys(obj);
      const kids = node.k;
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        let child = kids[key];
        if (child === undefined) { child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key }; kids[key] = child; }
        const v = obj[key];
        if (v !== null && typeof v === 'object') {
          if (Array.isArray(v)) pairs.push(child.c < 0 ? columnOf(child) : child.c, fmtArray(v));
          else walkKeys(v, child, pairs);
        } else {
          pairs.push(child.c < 0 ? columnOf(child) : child.c,
            typeof v === 'string' ? fmtStr(v) : typeof v === 'number' ? String(v) : v === null ? '' : v ? 'true' : 'false');
        }
      }
    }
    function walkForIn(obj, node, pairs) {
      const kids = node.k;
      for (const key in obj) {
        let child = kids[key];
        if (child === undefined) { child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key }; kids[key] = child; }
        const v = obj[key];
        if (v !== null && typeof v === 'object') {
          if (Array.isArray(v)) pairs.push(child.c < 0 ? columnOf(child) : child.c, fmtArray(v));
          else walkForIn(v, child, pairs);
        } else {
          pairs.push(child.c < 0 ? columnOf(child) : child.c,
            typeof v === 'string' ? fmtStr(v) : typeof v === 'number' ? String(v) : v === null ? '' : v ? 'true' : 'false');
        }
      }
    }
    function walkPar(obj, node, idxs, txts) {
      const keys = Object.keys(obj);
      const kids = node.k;
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        let child = kids[key];
        if (child === undefined) { child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key }; kids[key] = child; }
        const v = obj[key];
        if (v !== null && typeof v === 'object') {
          if (Array.isArray(v)) { idxs.push(child.c < 0 ? columnOf(child) : child.c); txts.push(fmtArray(v)); }
          else walkPar(v, child, idxs, txts);
        } else {
          idxs.push(child.c < 0 ? columnOf(child) : child.c);
          txts.push(typeof v === 'string' ? fmtStr(v) : typeof v === 'number' ? String(v) : v === null ? '' : v ? 'true' : 'false');
        }
      }
    }
    const nRows = rows.length;
    const rowPairs = new Array(nRows);
    const rowTxts = parallel ? new Array(nRows) : null;
    for (let r = 0; r < nRows; r++) {
      if (parallel) { const ix = [], tx = []; walkPar(rows[r], root, ix, tx); rowPairs[r] = ix; rowTxts[r] = tx; }
      else { const p = []; (walkMode === 'forin' ? walkForIn : walkKeys)(rows[r], root, p); rowPairs[r] = p; }
    }
    const nCols = names.length;
    const sorted = names.slice().sort();
    const newPos = Object.create(null);
    for (let i = 0; i < nCols; i++) newPos[sorted[i]] = i;
    const remap = new Int32Array(nCols);
    for (let i = 0; i < nCols; i++) remap[i] = newPos[names[i]];
    const runs = [''];
    for (let i = 1; i <= nCols; i++) runs.push(runs[i - 1] + ',');
    const dense = new Array(nCols).fill('');
    const chunks = [];
    let out = sorted.map(fmtStr).join(',') + '\n';
    if (chunked) { chunks.push(out); out = ''; }
    for (let r = 0; r < nRows; r++) {
      if (chunked && r > 0 && (r & 255) === 0) { chunks.push(out); out = ''; }
      if (parallel) {
        const idxs = rowPairs[r], txts = rowTxts[r];
        const cells = idxs.length;
        if (cells === 0) { out += (nCols > 1 ? runs[nCols - 1] : '') + '\n'; continue; }
        for (let i = 0; i < cells; i++) idxs[i] = remap[idxs[i]];
        for (let i = 1; i < cells; i++) {
          const idx = idxs[i], txt = txts[i];
          let j = i - 1;
          while (j >= 0 && idxs[j] > idx) { idxs[j + 1] = idxs[j]; txts[j + 1] = txts[j]; j--; }
          idxs[j + 1] = idx; txts[j + 1] = txt;
        }
        let prev = idxs[0];
        if (prev > 0) out += runs[prev];
        out += txts[0];
        for (let i = 1; i < cells; i++) { const c = idxs[i]; out += runs[c - prev]; out += txts[i]; prev = c; }
        const tail = nCols - 1 - prev;
        if (tail > 0) out += runs[tail];
        out += '\n';
        continue;
      }
      const pairs = rowPairs[r];
      const len = pairs.length;
      const cells = len / 2;
      if (hybrid && cells > 0 && cells * 3 > nCols) {
        for (let i = 0; i < len; i += 2) dense[remap[pairs[i]]] = pairs[i + 1];
        out += dense.join(',') + '\n';
        for (let i = 0; i < len; i += 2) dense[remap[pairs[i]]] = '';
        continue;
      }
      if (len === 0) { out += (nCols > 1 ? runs[nCols - 1] : '') + '\n'; continue; }
      for (let i = 0; i < len; i += 2) pairs[i] = remap[pairs[i]];
      for (let i = 2; i < len; i += 2) {
        const idx = pairs[i], txt = pairs[i + 1];
        let j = i - 2;
        while (j >= 0 && pairs[j] > idx) { pairs[j + 2] = pairs[j]; pairs[j + 3] = pairs[j + 1]; j -= 2; }
        pairs[j + 2] = idx; pairs[j + 3] = txt;
      }
      let prev = pairs[0];
      if (prev > 0) out += runs[prev];
      out += pairs[1];
      if (combined) {
        for (let i = 2; i < len; i += 2) { const c = pairs[i]; out += runs[c - prev] + pairs[i + 1]; prev = c; }
      } else {
        for (let i = 2; i < len; i += 2) { const c = pairs[i]; out += runs[c - prev]; out += pairs[i + 1]; prev = c; }
      }
      const tail = nCols - 1 - prev;
      if (tail > 0) out += runs[tail];
      out += '\n';
    }
    if (chunked) { chunks.push(out); return chunks.join(''); }
    return out;
  };
}

function timeit(fn, input, reps = 40) {
  // Force flatten + UTF-8 encode inside the timed region (writeFileSync does both).
  const wrapped = (t) => Buffer.from(fn(t), 'utf8').length;
  wrapped(input); wrapped(input);
  let best = Infinity;
  for (let i = 0; i < reps; i++) {
    const t0 = process.hrtime.bigint();
    wrapped(input);
    best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e6);
  }
  return best;
}

const VARIANTS = {
  'A2 direct': makeRun({}),
  'A6 hybrid': makeRun({ hybrid: true }),
  'A7 forin': makeRun({ walkMode: 'forin' }),
  'A8 combined': makeRun({ combined: true }),
  'A9 parallel': makeRun({ parallel: true }),
  'A10 chunked': makeRun({ chunked: true }),
  'A11 hyb+forin': makeRun({ hybrid: true, walkMode: 'forin' }),
};
for (const [name, fn] of Object.entries(VARIANTS)) {
  console.log(name.padEnd(14), fn(practiceText) === practiceOut ? 'practice OK' : 'MISMATCH');
}
console.log('\ncase      ' + Object.keys(VARIANTS).map((v) => v.padStart(12)).join(''));
let totals = {};
for (const [cname, input] of Object.entries(CASES)) {
  const row = [cname.padEnd(10)];
  for (const [vname, fn] of Object.entries(VARIANTS)) {
    const t = timeit(fn, input);
    totals[vname] = (totals[vname] || 0) + t;
    row.push(t.toFixed(2).padStart(12));
  }
  console.log(row.join(''));
}
console.log('TOTAL     ' + Object.values(totals).map((t) => t.toFixed(2).padStart(12)).join(''));
