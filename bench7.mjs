// Output-strategy variants; encoding modeled per chunk like writeSync does.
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

// Shared front half: returns {sorted, remap, rowPairs, nCols, runs}.
function front(textIn) {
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
  function walk(obj, node, pairs) {
    const keys = Object.keys(obj);
    const kids = node.k;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      let child = kids[key];
      if (child === undefined) { child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key }; kids[key] = child; }
      const v = obj[key];
      if (v !== null && typeof v === 'object') {
        if (Array.isArray(v)) pairs.push(child.c < 0 ? columnOf(child) : child.c, fmtArray(v));
        else walk(v, child, pairs);
      } else {
        pairs.push(child.c < 0 ? columnOf(child) : child.c,
          typeof v === 'string' ? fmtStr(v) : typeof v === 'number' ? String(v) : v === null ? '' : v ? 'true' : 'false');
      }
    }
  }
  const rowPairs = new Array(rows.length);
  for (let r = 0; r < rows.length; r++) { const p = []; walk(rows[r], root, p); rowPairs[r] = p; }
  const nCols = names.length;
  const sorted = names.slice().sort();
  const newPos = Object.create(null);
  for (let i = 0; i < nCols; i++) newPos[sorted[i]] = i;
  const remap = new Int32Array(nCols);
  for (let i = 0; i < nCols; i++) remap[i] = newPos[names[i]];
  const runs = [''];
  for (let i = 1; i <= nCols; i++) runs.push(runs[i - 1] + ',');
  // Sort each row's pairs once (shared by all emit strategies).
  for (let r = 0; r < rowPairs.length; r++) {
    const pairs = rowPairs[r];
    const len = pairs.length;
    for (let i = 0; i < len; i += 2) pairs[i] = remap[pairs[i]];
    for (let i = 2; i < len; i += 2) {
      const idx = pairs[i], txt = pairs[i + 1];
      let j = i - 2;
      while (j >= 0 && pairs[j] > idx) { pairs[j + 2] = pairs[j]; pairs[j + 3] = pairs[j + 1]; j -= 2; }
      pairs[j + 2] = idx; pairs[j + 3] = txt;
    }
  }
  return { sorted, rowPairs, nCols, runs };
}

function rowRope(pairs, nCols, runs) {
  const len = pairs.length;
  if (len === 0) return (nCols > 1 ? runs[nCols - 1] : '') + '\n';
  let s = '';
  let prev = pairs[0];
  if (prev > 0) s += runs[prev];
  s += pairs[1];
  for (let i = 2; i < len; i += 2) { const c = pairs[i]; s += runs[c - prev]; s += pairs[i + 1]; prev = c; }
  const tail = nCols - 1 - prev;
  if (tail > 0) s += runs[tail];
  return s + '\n';
}

function makeEmit(mode) {
  return function run(textIn) {
    const { sorted, rowPairs, nCols, runs } = front(textIn);
    const header = sorted.map(fmtStr).join(',') + '\n';
    if (mode === 'rope') {
      let out = header;
      for (let r = 0; r < rowPairs.length; r++) out += rowRope(rowPairs[r], nCols, runs);
      return [out];
    }
    if (mode === 'rowsjoin') {
      const parts = [header];
      for (let r = 0; r < rowPairs.length; r++) parts.push(rowRope(rowPairs[r], nCols, runs));
      return [parts.join('')];
    }
    if (mode === 'pieces') {
      const pieces = [header];
      for (let r = 0; r < rowPairs.length; r++) {
        const pairs = rowPairs[r];
        const len = pairs.length;
        if (len === 0) { if (nCols > 1) pieces.push(runs[nCols - 1]); pieces.push('\n'); continue; }
        let prev = pairs[0];
        if (prev > 0) pieces.push(runs[prev]);
        pieces.push(pairs[1]);
        for (let i = 2; i < len; i += 2) { const c = pairs[i]; pieces.push(runs[c - prev], pairs[i + 1]); prev = c; }
        const tail = nCols - 1 - prev;
        if (tail > 0) pieces.push(runs[tail]);
        pieces.push('\n');
      }
      return [pieces.join('')];
    }
    // chunked by accumulated length; returns chunk list (encoded per chunk)
    const limit = mode === 'chunk16k' ? 16384 : mode === 'chunk64k' ? 65536 : 262144;
    const chunks = [];
    let out = header;
    for (let r = 0; r < rowPairs.length; r++) {
      out += rowRope(rowPairs[r], nCols, runs);
      if (out.length >= limit) { chunks.push(out); out = ''; }
    }
    chunks.push(out);
    return chunks;
  };
}

function timeit(fn, input, reps = 40) {
  const wrapped = (t) => { let n = 0; for (const c of fn(t)) n += Buffer.from(c, 'utf8').length; return n; };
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
  'rope': makeEmit('rope'),
  'rowsjoin': makeEmit('rowsjoin'),
  'pieces': makeEmit('pieces'),
  'chunk16k': makeEmit('chunk16k'),
  'chunk64k': makeEmit('chunk64k'),
  'chunk256k': makeEmit('chunk256k'),
};
for (const [name, fn] of Object.entries(VARIANTS)) {
  console.log(name.padEnd(12), fn(practiceText).join('') === practiceOut ? 'practice OK' : 'MISMATCH');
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
