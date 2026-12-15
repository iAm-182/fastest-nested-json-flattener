// In-process A/B benchmark of algorithm variants (startup excluded).
import { readFileSync } from 'node:fs';

const KIT = process.env.HOME + '/makefun/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit';
const practiceText = readFileSync(KIT + '/examples/input/p1-practice.in', 'utf8');
const practiceOut = readFileSync(KIT + '/examples/reference/p1-practice.out', 'utf8');

// Synthetic cases (seeded, same shapes as harness).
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

const CASES = {
  practice: practiceText,
  log: JSON.stringify(log),
  wide: JSON.stringify(wide),
  arrays: JSON.stringify(arr),
  deep: JSON.stringify(deep),
  text: JSON.stringify(text),
  nums: JSON.stringify(nums),
};

// ---- shared formatting variants ----
function fmtStrIdx(s) {
  if (s.indexOf(',') < 0 && s.indexOf('"') < 0 && s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
  return '"' + s.replaceAll('"', '""') + '"';
}
const REQ = /[",\n\r]/;
function fmtStrRe(s) {
  if (!REQ.test(s)) return s;
  return '"' + s.replaceAll('"', '""') + '"';
}
function fmtStrBranch(s) {
  const q = s.indexOf('"');
  if (q < 0 && s.indexOf(',') < 0 && s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
  return q < 0 ? '"' + s + '"' : '"' + s.replaceAll('"', '""') + '"';
}
function fmtArrScan(a) {
  const t = JSON.stringify(a);
  if (t.indexOf(',') < 0 && t.indexOf('"') < 0) return t;
  return '"' + t.replaceAll('"', '""') + '"';
}
// Custom serializer: builds JSON text with quotes pre-doubled for CSV and
// tracks comma/quote flags, so no rescan is needed.
let serComma = false, serQuote = false;
function serVal(v) {
  if (v === null) return 'null';
  const t = typeof v;
  if (t === 'number') return String(v);
  if (t === 'boolean') return v ? 'true' : 'false';
  if (t === 'string') { serQuote = true; return JSON.stringify(v).replaceAll('"', '""'); }
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    if (v.length > 1) serComma = true;
    let s = '[' + serVal(v[0]);
    for (let i = 1; i < v.length; i++) s += ',' + serVal(v[i]);
    return s + ']';
  }
  const keys = Object.keys(v);
  if (keys.length === 0) return '{}';
  serQuote = true;
  if (keys.length > 1) serComma = true;
  let s = '{' + JSON.stringify(keys[0]).replaceAll('"', '""') + ':' + serVal(v[keys[0]]);
  for (let i = 1; i < keys.length; i++) s += ',' + JSON.stringify(keys[i]).replaceAll('"', '""') + ':' + serVal(v[keys[i]]);
  return s + '}';
}
function fmtArrSer(a) {
  // Fast path: flat number array.
  let allNum = a.length > 0;
  for (let i = 0; i < a.length; i++) if (typeof a[i] !== 'number') { allNum = false; break; }
  if (allNum) {
    const t = '[' + a.join(',') + ']';
    return a.length > 1 ? '"' + t + '"' : t;
  }
  if (a.length === 0) return '[]';
  serComma = false; serQuote = false;
  const t = serVal(a);
  return (serComma || serQuote) ? '"' + t + '"' : t;
}

// ---- engine variants ----
function makeEngine(fmtStr, fmtArray, emitMode) {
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
    function walk(obj, node, pairs) {
      const keys = Object.keys(obj);
      const kids = node.k;
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        let child = kids[key];
        if (child === undefined) {
          child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key };
          kids[key] = child;
        }
        const v = obj[key];
        if (v !== null && typeof v === 'object') {
          if (Array.isArray(v)) pairs.push(child.c < 0 ? columnOf(child) : child.c, fmtArray(v));
          else walk(v, child, pairs);
        } else {
          if (child.c < 0) columnOf(child);
          pairs.push(child.c, typeof v === 'string' ? fmtStr(v) : typeof v === 'number' ? String(v) : v === null ? '' : v ? 'true' : 'false');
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

    if (emitMode === 'dense') {
      const dense = new Array(nCols).fill('');
      const pieces = [];
      for (let i = 0; i < nCols; i++) { if (i > 0) pieces.push(','); pieces.push(fmtStr(sorted[i])); }
      pieces.push('\n');
      for (let r = 0; r < rowPairs.length; r++) {
        const pairs = rowPairs[r];
        for (let i = 0; i < pairs.length; i += 2) dense[remap[pairs[i]]] = pairs[i + 1];
        pieces.push(dense.join(','), '\n');
        for (let i = 0; i < pairs.length; i += 2) dense[remap[pairs[i]]] = '';
      }
      return pieces.join('');
    }
    // sparse comma runs
    const pieces = [];
    for (let i = 0; i < nCols; i++) { if (i > 0) pieces.push(','); pieces.push(fmtStr(sorted[i])); }
    pieces.push('\n');
    for (let r = 0; r < rowPairs.length; r++) {
      const pairs = rowPairs[r];
      const len = pairs.length;
      if (len === 0) { if (nCols > 1) pieces.push(runs[nCols - 1]); pieces.push('\n'); continue; }
      for (let i = 0; i < len; i += 2) pairs[i] = remap[pairs[i]];
      for (let i = 2; i < len; i += 2) {
        const idx = pairs[i], txt = pairs[i + 1];
        let j = i - 2;
        while (j >= 0 && pairs[j] > idx) { pairs[j + 2] = pairs[j]; pairs[j + 3] = pairs[j + 1]; j -= 2; }
        pairs[j + 2] = idx; pairs[j + 3] = txt;
      }
      let prev = pairs[0];
      if (prev > 0) pieces.push(runs[prev]);
      pieces.push(pairs[1]);
      for (let i = 2; i < len; i += 2) { const c = pairs[i]; pieces.push(runs[c - prev], pairs[i + 1]); prev = c; }
      const tail = nCols - 1 - prev;
      if (tail > 0) pieces.push(runs[tail]);
      pieces.push('\n');
    }
    return pieces.join('');
  };
}

// Reference-like engine: name concat + Map per row + regex quoting.
function runRef(textIn) {
  const rows = JSON.parse(textIn);
  const colSet = new Set();
  const flat = rows.map((row) => {
    const m = new Map();
    (function rec(obj, prefix) {
      for (const k of Object.keys(obj)) {
        const name = prefix === '' ? k : prefix + '.' + k;
        const v = obj[k];
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) rec(v, name);
        else { colSet.add(name); m.set(name, v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v)); }
      }
    })(row, '');
    return m;
  });
  const cols = [...colSet].sort();
  const q = (s) => (REQ.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s);
  let out = cols.map(q).join(',') + '\n';
  for (const m of flat) out += cols.map((c) => q(m.get(c) ?? '')).join(',') + '\n';
  return out;
}

const VARIANTS = {
  'v1 idx+scan+sparse': makeEngine(fmtStrIdx, fmtArrScan, 'sparse'),
  're+scan+sparse': makeEngine(fmtStrRe, fmtArrScan, 'sparse'),
  'branch+scan+sparse': makeEngine(fmtStrBranch, fmtArrScan, 'sparse'),
  'branch+ser+sparse': makeEngine(fmtStrBranch, fmtArrSer, 'sparse'),
  'branch+ser+dense': makeEngine(fmtStrBranch, fmtArrSer, 'dense'),
  'branch+scan+dense': makeEngine(fmtStrBranch, fmtArrScan, 'dense'),
  'reference-like': runRef,
};

function timeit(fn, input, reps = 30) {
  fn(input); fn(input); // warmup
  let best = Infinity;
  for (let i = 0; i < reps; i++) {
    const t0 = process.hrtime.bigint();
    fn(input);
    const t1 = process.hrtime.bigint();
    const ms = Number(t1 - t0) / 1e6;
    if (ms < best) best = ms;
  }
  return best;
}

// Correctness first.
for (const [name, fn] of Object.entries(VARIANTS)) {
  const got = fn(practiceText);
  console.log(name.padEnd(24), got === practiceOut ? 'practice OK' : 'PRACTICE MISMATCH');
}

console.log('\ncase        ' + Object.keys(VARIANTS).map((v) => v.slice(0, 12).padStart(13)).join(''));
for (const [cname, input] of Object.entries(CASES)) {
  const row = [cname.padEnd(12)];
  for (const fn of Object.values(VARIANTS)) row.push(timeit(fn, input).toFixed(2).padStart(13));
  console.log(row.join(''));
}

// Phase breakdown for the best-so-far shape on practice.
console.log('\nphase breakdown (practice, ms, best of 30):');
console.log(' JSON.parse only:', timeit((t) => JSON.parse(t), practiceText).toFixed(2));
console.log(' read+parse (from disk):', timeit(() => JSON.parse(readFileSync(KIT + '/examples/input/p1-practice.in', 'utf8')), '').toFixed(2));
