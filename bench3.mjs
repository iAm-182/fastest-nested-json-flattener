// Phase profile + walk/emit micro-variants.
import { readFileSync } from 'node:fs';
const KIT = process.env.HOME + '/makefun/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit';
const practiceText = readFileSync(KIT + '/examples/input/p1-practice.in', 'utf8');
const practiceOut = readFileSync(KIT + '/examples/reference/p1-practice.out', 'utf8');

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

// Engine with pluggable walk (keys|forin) and emit (sparse|dense|rope|chunked|hybrid).
function run(textIn, walkMode, emitMode) {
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
  function leaf(child, v, pairs) {
    if (child.c < 0) columnOf(child);
    pairs.push(child.c, typeof v === 'string' ? fmtStr(v) : typeof v === 'number' ? String(v) : v === null ? '' : v ? 'true' : 'false');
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
        if (Array.isArray(v)) { if (child.c < 0) columnOf(child); pairs.push(child.c, fmtArray(v)); }
        else walkKeys(v, child, pairs);
      } else leaf(child, v, pairs);
    }
  }
  function walkForIn(obj, node, pairs) {
    const kids = node.k;
    for (const key in obj) {
      let child = kids[key];
      if (child === undefined) { child = { c: -1, k: Object.create(null), n: node.n === '' ? key : node.n + '.' + key }; kids[key] = child; }
      const v = obj[key];
      if (v !== null && typeof v === 'object') {
        if (Array.isArray(v)) { if (child.c < 0) columnOf(child); pairs.push(child.c, fmtArray(v)); }
        else walkForIn(v, child, pairs);
      } else leaf(child, v, pairs);
    }
  }
  const walk = walkMode === 'forin' ? walkForIn : walkKeys;
  const rowPairs = new Array(rows.length);
  let totalCells = 0;
  for (let r = 0; r < rows.length; r++) { const p = []; walk(rows[r], root, p); rowPairs[r] = p; totalCells += p.length / 2; }
  const nCols = names.length;
  const sorted = names.slice().sort();
  const newPos = Object.create(null);
  for (let i = 0; i < nCols; i++) newPos[sorted[i]] = i;
  const remap = new Int32Array(nCols);
  for (let i = 0; i < nCols; i++) remap[i] = newPos[names[i]];
  const runs = [''];
  for (let i = 1; i <= nCols; i++) runs.push(runs[i - 1] + ',');
  const header = sorted.map(fmtStr).join(',');

  function sparseRow(pairs, pieces) {
    const len = pairs.length;
    if (len === 0) { if (nCols > 1) pieces.push(runs[nCols - 1]); pieces.push('\n'); return; }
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
  const dense = new Array(nCols).fill('');
  function denseRow(pairs, pieces) {
    for (let i = 0; i < pairs.length; i += 2) dense[remap[pairs[i]]] = pairs[i + 1];
    pieces.push(dense.join(','), '\n');
    for (let i = 0; i < pairs.length; i += 2) dense[remap[pairs[i]]] = '';
  }

  if (emitMode === 'rope') {
    let out = header + '\n';
    const pieces = [];
    for (let r = 0; r < rowPairs.length; r++) {
      pieces.length = 0;
      sparseRow(rowPairs[r], pieces);
      out += pieces.join('');
    }
    return out;
  }
  const pieces = [header, '\n'];
  const useDense = emitMode === 'dense' || (emitMode === 'hybrid' && totalCells * 3 > rowPairs.length * nCols);
  for (let r = 0; r < rowPairs.length; r++) {
    if (emitMode === 'hybrid') {
      // per-row: dense when this row fills a good share of the columns
      if (rowPairs[r].length / 2 * 4 > nCols) denseRow(rowPairs[r], pieces);
      else sparseRow(rowPairs[r], pieces);
    } else if (useDense) denseRow(rowPairs[r], pieces);
    else sparseRow(rowPairs[r], pieces);
  }
  return pieces.join('');
}

function timeit(fn, reps = 40) {
  fn(); fn();
  let best = Infinity;
  for (let i = 0; i < reps; i++) {
    const t0 = process.hrtime.bigint();
    fn();
    const t1 = process.hrtime.bigint();
    best = Math.min(best, Number(t1 - t0) / 1e6);
  }
  return best;
}

const rows = JSON.parse(practiceText);
let cells = 0, objs = 0;
(function count(o) { objs++; for (const k of Object.keys(o)) { const v = o[k]; if (v !== null && typeof v === 'object' && !Array.isArray(v)) count(v); else cells++; } })({ r: rows });
console.log('practice: rows', rows.length, 'cells', cells, 'objects(incl rows)', objs);

for (const wm of ['keys', 'forin']) {
  for (const em of ['sparse', 'dense', 'rope', 'hybrid']) {
    const out = run(practiceText, wm, em);
    console.log(wm.padEnd(6), em.padEnd(7), out === practiceOut ? 'OK ' : 'BAD', timeit(() => run(practiceText, wm, em)).toFixed(2) + 'ms');
  }
}
console.log('parse only:', timeit(() => JSON.parse(practiceText)).toFixed(2) + 'ms');
