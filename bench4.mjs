// Structural variants: two-pass, program-cache trie, hybrid rope emit.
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
const nums = [];
for (let i = 0; i < 2400; i++) nums.push({ g: { a: ri(100000), b: rnd() * 1000, c: 1e21, d: true, e: null, f: [1, 2, 3] }, h: { x: ri(10), y: -2.5 } });
const CASES = { practice: practiceText, log: JSON.stringify(log), wide: JSON.stringify(wide), arrays: JSON.stringify(arr), deep: JSON.stringify(deep), nums: JSON.stringify(nums) };

function fmtStr(s) {
  const q = s.indexOf('"');
  if (q < 0 && s.indexOf(',') < 0 && s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return s;
  return q < 0 ? '"' + s + '"' : '"' + s.replaceAll('"', '""') + '"';
}
function fmtArray(a) {
  const t = JSON.stringify(a);
  if (t.indexOf(',') < 0 && t.indexOf('"') < 0) return t;
  return '"' + t.replaceAll('"', '""') + '"';
}
function fmtVal(v) {
  return typeof v === 'string' ? fmtStr(v) : typeof v === 'number' ? String(v) : v === null ? '' : v ? 'true' : 'false';
}

// A: one-pass, pairs, rope sparse emit (bench3 winner shape, leaf inlined).
function runA(textIn) {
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
  let out = sorted.map(fmtStr).join(',') + '\n';
  const pieces = [];
  for (let r = 0; r < rowPairs.length; r++) {
    const pairs = rowPairs[r];
    const len = pairs.length;
    pieces.length = 0;
    if (len === 0) { if (nCols > 1) pieces.push(runs[nCols - 1]); pieces.push('\n'); out += pieces.join(''); continue; }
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
    out += pieces.join('');
  }
  return out;
}

// B: two-pass. Pass 1 collects columns via trie (structure only). Sort.
// Pass 2 walks again, formatting and placing cells at final positions,
// emitting each row immediately (dense scan or sparse via touched sort).
function runB(textIn, denseScan) {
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
  function walk1(obj, node) {
    const keys = Object.keys(obj);
    const kids = node.k;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      let child = kids[key];
      if (child === undefined) { child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key }; kids[key] = child; }
      const v = obj[key];
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) walk1(v, child);
      else if (child.c < 0) columnOf(child);
    }
  }
  for (let r = 0; r < rows.length; r++) walk1(rows[r], root);
  const nCols = names.length;
  const sorted = names.slice().sort();
  const newPos = Object.create(null);
  for (let i = 0; i < nCols; i++) newPos[sorted[i]] = i;
  // Rewrite trie column indices to final positions.
  (function fix(node) {
    if (node.c >= 0) node.c = newPos[names[node.c]];
    const kids = node.k;
    for (const k in kids) fix(kids[k]);
  })(root);
  const runs = [''];
  for (let i = 1; i <= nCols; i++) runs.push(runs[i - 1] + ',');
  let out = sorted.map(fmtStr).join(',') + '\n';
  const dense = new Array(nCols).fill('');
  const touched = [];
  const pieces = [];
  function walk2(obj, node) {
    const keys = Object.keys(obj);
    const kids = node.k;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const child = kids[key];
      const v = obj[key];
      if (v !== null && typeof v === 'object') {
        if (Array.isArray(v)) { dense[child.c] = fmtArray(v); touched.push(child.c); }
        else walk2(v, child);
      } else { dense[child.c] = fmtVal(v); touched.push(child.c); }
    }
  }
  for (let r = 0; r < rows.length; r++) {
    touched.length = 0;
    walk2(rows[r], root);
    if (denseScan) {
      out += dense.join(',') + '\n';
    } else {
      touched.sort((a, b) => a - b);
      pieces.length = 0;
      if (touched.length === 0) { if (nCols > 1) pieces.push(runs[nCols - 1]); }
      else {
        let prev = touched[0];
        if (prev > 0) pieces.push(runs[prev]);
        pieces.push(dense[prev]);
        for (let i = 1; i < touched.length; i++) { const c = touched[i]; pieces.push(runs[c - prev], dense[c]); prev = c; }
        const tail = nCols - 1 - prev;
        if (tail > 0) pieces.push(runs[tail]);
      }
      pieces.push('\n');
      out += pieces.join('');
    }
    for (let i = 0; i < touched.length; i++) dense[touched[i]] = '';
  }
  return out;
}

// D: program-cache trie. Each node caches [key, child] pairs; lookup scans
// the cache with === (internalized keys) before falling back to the map.
function runD(textIn) {
  const rows = JSON.parse(textIn);
  const names = [];
  const colByName = Object.create(null);
  const root = { c: -1, k: Object.create(null), n: '', p: [] };
  function columnOf(node) {
    let idx = colByName[node.n];
    if (idx === undefined) { idx = names.length; names.push(node.n); colByName[node.n] = idx; }
    node.c = idx;
    return idx;
  }
  function walk(obj, node, pairs) {
    const keys = Object.keys(obj);
    const prog = node.p;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      let child;
      for (let j = 0; j < prog.length; j += 2) if (prog[j] === key) { child = prog[j + 1]; break; }
      if (child === undefined) {
        child = node.k[key];
        if (child === undefined) { child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key, p: [] }; node.k[key] = child; }
        prog.push(key, child);
      }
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
  let out = sorted.map(fmtStr).join(',') + '\n';
  const pieces = [];
  for (let r = 0; r < rowPairs.length; r++) {
    const pairs = rowPairs[r];
    const len = pairs.length;
    pieces.length = 0;
    if (len === 0) { if (nCols > 1) pieces.push(runs[nCols - 1]); pieces.push('\n'); out += pieces.join(''); continue; }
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
    out += pieces.join('');
  }
  return out;
}

function timeit(fn, input, reps = 40) {
  fn(input); fn(input);
  let best = Infinity;
  for (let i = 0; i < reps; i++) {
    const t0 = process.hrtime.bigint();
    fn(input);
    best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e6);
  }
  return best;
}

const VARIANTS = {
  'A one-pass rope': (t) => runA(t),
  'B two-pass sparse': (t) => runB(t, false),
  'B two-pass dense': (t) => runB(t, true),
  'D prog-cache': (t) => runD(t),
};
for (const [name, fn] of Object.entries(VARIANTS)) {
  console.log(name.padEnd(20), fn(practiceText) === practiceOut ? 'practice OK' : 'MISMATCH');
}
console.log('\ncase      ' + Object.keys(VARIANTS).map((v) => v.padStart(18)).join(''));
for (const [cname, input] of Object.entries(CASES)) {
  const row = [cname.padEnd(10)];
  for (const fn of Object.values(VARIANTS)) row.push(timeit(fn, input).toFixed(2).padStart(18));
  console.log(row.join(''));
}
