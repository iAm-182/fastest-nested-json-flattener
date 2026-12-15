// Test harness: grade against public examples, fuzz vs a slow reference,
// and benchmark whole-process runs. Usage:
//   node harness.mjs grade | fuzz [n] | bench [main.ts]
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const KIT = process.env.HOME + '/makefun/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit';
const BUILD = process.env.HOME + '/makefun/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-build';
const MAIN = process.env.MAIN || (BUILD + '/main.ts');
const TMP = '/tmp/flatbench';
mkdirSync(TMP + '/in', { recursive: true });
mkdirSync(TMP + '/out', { recursive: true });

function runMain(inputText, id = 'case') {
  rmSync(TMP + '/in', { recursive: true, force: true });
  rmSync(TMP + '/out', { recursive: true, force: true });
  mkdirSync(TMP + '/in', { recursive: true });
  mkdirSync(TMP + '/out', { recursive: true });
  writeFileSync(TMP + '/in/' + id + '.in', inputText);
  const r = spawnSync(process.execPath, [MAIN], {
    env: { ...process.env, MAKEFUN_INPUT_DIR: TMP + '/in', MAKEFUN_OUTPUT_DIR: TMP + '/out' },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error('main failed: ' + r.stderr);
  return readFileSync(TMP + '/out/' + id + '.out');
}

// Slow, obviously-correct reference straight from the brief's words.
function reference(text) {
  const rows = JSON.parse(text);
  const colSet = new Set();
  const flatRows = rows.map((row) => {
    const m = new Map();
    (function rec(obj, prefix) {
      for (const k of Object.keys(obj)) {
        const name = prefix === '' ? k : prefix + '.' + k;
        const v = obj[k];
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) rec(v, name);
        else {
          colSet.add(name);
          m.set(name, v === null ? '' : typeof v === 'string' ? v : typeof v === 'number' ? JSON.stringify(v) : typeof v === 'boolean' ? String(v) : JSON.stringify(v));
        }
      }
    })(row, '');
    return m;
  });
  const cols = [...colSet].sort();
  const q = (s) => (/[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s);
  let out = cols.map(q).join(',') + '\n';
  for (const m of flatRows) out += cols.map((c) => q(m.get(c) ?? '')).join(',') + '\n';
  return Buffer.from(out, 'utf8');
}

function grade() {
  const cases = ['ex1-brief', 'ex2-edges', 'ex3-empty', 'ex4-no-columns', 'p1-practice'];
  let ok = true;
  for (const c of cases) {
    const input = readFileSync(KIT + '/examples/input/' + c + '.in', 'utf8');
    const expected = readFileSync(KIT + '/examples/reference/' + c + '.out');
    const got = runMain(input, c);
    const got2 = runMain(input, c);
    const pass = got.equals(expected) && got.equals(got2);
    console.log(c, pass ? 'PASS' : 'FAIL', 'bytes', got.length, 'expected', expected.length, got.equals(got2) ? 'deterministic' : 'NON-DETERMINISTIC');
    if (!pass) {
      ok = false;
      for (let i = 0; i < Math.min(got.length, expected.length); i++) {
        if (got[i] !== expected[i]) {
          console.log(' first diff at', i, 'got', JSON.stringify(got.subarray(Math.max(0, i - 30), i + 30).toString()), 'want', JSON.stringify(expected.subarray(Math.max(0, i - 30), i + 30).toString()));
          break;
        }
      }
    }
  }
  console.log(ok ? 'ALL PASS' : 'FAILURES PRESENT');
}

// Seeded RNG + nasty random JSON generator.
let seed = 1234567;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function ri(n) { return Math.floor(rnd() * n); }
const KEYS = ['a', 'b', 'user', 'name', 'id', 'x.y', 'a-b', 'a0', '10', '2', 'Zeta', 'alpha', '__proto__', 'constructor', 'toString', 'say,"hi"', 'é', '😀', '', 'with space', '', 'deep', 'k,', '"q"', 'tab\tk', 'nl\nk', 'ｚ', 'A', 'zz'];
const STRS = ['', 'x', 'Ada', 'Bob, Jr.', 'she said "hi"', 'one\ntwo', 'a\rb', 'a\tb', '  padded  ', ',', '"', '""', 'é😀', 'line1\r\nline2', 'plain', 'a,b"c\nd', '　', 'long ' + 'word '.repeat(30), '\u0001ctl', 'trailing ', ' leading'];
function randValue(depth) {
  const t = rnd();
  if (depth < 5 && t < 0.28) {
    const o = {};
    const n = ri(4);
    for (let i = 0; i < n; i++) o[KEYS[ri(KEYS.length - 1) + 1] + (rnd() < 0.3 ? ri(5) : '')] = randValue(depth + 1);
    return o;
  }
  if (t < 0.45) {
    const n = ri(5);
    const a = [];
    for (let i = 0; i < n; i++) a.push(randValue(depth + 2));
    return a;
  }
  if (t < 0.65) return STRS[ri(STRS.length)];
  if (t < 0.8) return [0, 1, -2.5, 1e21, 1e-7, 0.000001, 9007199254740991, 3.14159, -0, 1e100, 5e-324][ri(11)];
  if (t < 0.9) return rnd() < 0.5;
  return null;
}
function randCase() {
  const rows = [];
  const n = ri(9);
  for (let i = 0; i < n; i++) {
    const row = {};
    const m = ri(6);
    for (let j = 0; j < m; j++) {
      const k = KEYS[ri(KEYS.length - 1) + 1] + (rnd() < 0.25 ? ri(4) : '');
      row[k] = randValue(0);
    }
    rows.push(row);
  }
  // Vary whitespace/escapes: JSON.stringify then sometimes pretty-print.
  return rnd() < 0.4 ? JSON.stringify(rows, null, 2) : JSON.stringify(rows);
}

function fuzz(n = 300) {
  let fails = 0;
  for (let i = 0; i < n; i++) {
    const text = randCase();
    // Guarantee the brief's bound: no row gives two values for one column.
    // The reference Map keeps the last; our program would emit both pairs.
    // Skip cases violating the bound (detected via duplicate flattened names).
    const rows = JSON.parse(text);
    let bad = false;
    for (const row of rows) {
      const seen = new Set();
      (function rec(o, p) {
        for (const k of Object.keys(o)) {
          const name = p === '' ? k : p + '.' + k;
          const v = o[k];
          if (v !== null && typeof v === 'object' && !Array.isArray(v)) rec(v, name);
          else { if (seen.has(name)) bad = true; seen.add(name); }
        }
      })(row, '');
    }
    if (bad) continue;
    const want = reference(text);
    const got = runMain(text, 'fz');
    if (!got.equals(want)) {
      fails++;
      console.log('FUZZ FAIL case', i);
      console.log(' input:', text.slice(0, 400));
      console.log(' got :', JSON.stringify(got.toString().slice(0, 300)));
      console.log(' want:', JSON.stringify(want.toString().slice(0, 300)));
      if (fails >= 3) break;
    }
  }
  console.log(fails === 0 ? `FUZZ PASS (${n} cases)` : `FUZZ FAILURES: ${fails}`);
}

function bench() {
  const cases = {
    practice: readFileSync(KIT + '/examples/input/p1-practice.in', 'utf8'),
    edges: readFileSync(KIT + '/examples/input/ex2-edges.in', 'utf8'),
  };
  // Synthetic worst cases mirroring the hidden-test descriptions.
  const log = [];
  for (let i = 0; i < 5000; i++) log.push({ ts: '2026-12-15T00:00:00Z', level: 'info', msg: 'event ' + i + (i % 97 === 0 ? '\nsecond line, with comma' : ''), svc: 'api', ctx: { req: 'r' + i, user: { id: i, name: 'u' + i } } });
  cases.log = JSON.stringify(log);
  const wide = [];
  for (let i = 0; i < 1100; i++) { const r = {}; for (let j = 0; j < 6; j++) r['g' + ri(40)] = { ['f' + ri(30)]: ri(1000) }; wide.push(r); }
  cases.wide = JSON.stringify(wide);
  const arr = [];
  for (let i = 0; i < 400; i++) arr.push({ nums: Array.from({ length: 200 }, () => ri(10000)), strs: Array.from({ length: 50 }, () => 's' + ri(100)), objs: [{ k: 'v', n: null, a: [1, 2] }], one: [7], empty: [] });
  cases.arrays = JSON.stringify(arr);
  const deep = [];
  for (let i = 0; i < 1100; i++) { let o = { leaf: i, s: 'x' }; for (let d = 0; d < 28; d++) o = { n: o, v: d }; deep.push(o); }
  cases.deep = JSON.stringify(deep);
  const text = [];
  for (let i = 0; i < 2500; i++) text.push({ a: 'x,y "q"\nline\r\n' + i, b: '  pad ' + i, c: 'é😀'.repeat(5), d: i % 3 ? 'plain' : '"' });
  cases.text = JSON.stringify(text);

  for (const [name, input] of Object.entries(cases)) {
    writeFileSync(TMP + '/in/bench.in', input);
    rmSync(TMP + '/in/case.in', { force: true });
    const times = [];
    for (let i = 0; i < 15; i++) {
      const t0 = process.hrtime.bigint();
      const r = spawnSync(process.execPath, [MAIN], { env: { ...process.env, MAKEFUN_INPUT_DIR: TMP + '/in', MAKEFUN_OUTPUT_DIR: TMP + '/out' } });
      const t1 = process.hrtime.bigint();
      if (r.status !== 0) throw new Error('bench run failed: ' + r.stderr);
      times.push(Number(t1 - t0) / 1e6);
    }
    times.sort((a, b) => a - b);
    const out = readFileSync(TMP + '/out/bench.out');
    const want = reference(input);
    console.log(name.padEnd(9), 'in', String(input.length).padStart(8), 'out', String(out.length).padStart(8),
      'min', times[0].toFixed(1) + 'ms', 'med', times[7].toFixed(1) + 'ms', out.equals(want) ? 'correct' : 'WRONG');
  }
}

const mode = process.argv[2] || 'grade';
if (mode === 'grade') grade();
else if (mode === 'fuzz') fuzz(Number(process.argv[3]) || 300);
else if (mode === 'bench') bench();
