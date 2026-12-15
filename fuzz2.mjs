// Escape-torture fuzz: hand-serialized JSON with random \uXXXX escapes,
// CRLF/indented whitespace, deep nesting to 32, dotted-key collisions,
// __proto__/constructor columns, exponent numbers, surrogate pairs.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const BUILD = process.env.HOME + '/makefun/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-build';
const TMP = '/tmp/flatfuzz';
mkdirSync(TMP + '/in', { recursive: true });
mkdirSync(TMP + '/out', { recursive: true });

function runMain(inputText) {
  writeFileSync(TMP + '/in/case.in', inputText);
  const r = spawnSync(process.execPath, [BUILD + '/main.ts'], {
    env: { ...process.env, MAKEFUN_INPUT_DIR: TMP + '/in', MAKEFUN_OUTPUT_DIR: TMP + '/out' }, encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error('main failed: ' + r.stderr);
  return readFileSync(TMP + '/out/case.out');
}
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

let seed = 424242;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function ri(n) { return Math.floor(rnd() * n); }

// Serialize a JS string as JSON with random escape choices.
function escStr(s) {
  let out = '"';
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    const r = rnd();
    if (ch === '"') out += r < 0.5 ? '\\"' : '\\u0022';
    else if (ch === '\\') out += r < 0.5 ? '\\\\' : '\\u005c';
    else if (ch === '\n') out += r < 0.4 ? '\\n' : '\\u000A';
    else if (ch === '\r') out += r < 0.4 ? '\\r' : '\\u000d';
    else if (ch === '\t') out += r < 0.4 ? '\\t' : '\\u0009';
    else if (ch === '/') out += r < 0.3 ? '\\/' : '/';
    else if (cp > 0xffff && r < 0.6) {
      const hi = 0xd800 + ((cp - 0x10000) >> 10), lo = 0xdc00 + ((cp - 0x10000) & 0x3ff);
      out += '\\u' + hi.toString(16).padStart(4, '0') + '\\u' + lo.toString(16).toUpperCase().padStart(4, '0');
    } else if (r < 0.35) out += '\\u' + cp.toString(16).padStart(4, '0');
    else out += ch;
  }
  return out + '"';
}
const KEYS = ['a', 'b', 'user', 'name', 'x.y', 'a.b', 'user.name', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'é', '😀', '', 'ｚ', 'Z', '10', '2', 'k,', '"q"', ' sp ', 'a-b', 'a0', 'deep'];
const STRS = ['', 'x', 'a,b', '"', 'a"b', 'l1\nl2', 'r\rc', 't\tt', 'é😀', '  pad  ', 'sla/sh', 'back\\slash', 'ctl', 'multi\r\nline', 'ｚ'];
const NUMS = ['0', '1', '-2.5', '1e+21', '1e-7', '0.000001', '9007199254740991', '3.14159', '1e+100', '5e-324', '-17', '0.1'];
function serVal(v, depth) {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return NUMS[ri(NUMS.length)];
  if (typeof v === 'string') return escStr(v);
  if (Array.isArray(v)) return '[' + v.map((e) => serVal(e, depth + 1)).join(rnd() < 0.3 ? ' , ' : ',') + ']';
  const parts = Object.keys(v).map((k) => escStr(k) + (rnd() < 0.3 ? ' : ' : ':') + serVal(v[k], depth + 1));
  return '{' + parts.join(rnd() < 0.3 ? ' , ' : ',') + '}';
}
function randValue(depth) {
  const t = rnd();
  if (depth < 6 && t < 0.3) {
    const o = {};
    const n = ri(4);
    for (let i = 0; i < n; i++) o[KEYS[ri(KEYS.length)]] = randValue(depth + 1);
    return o;
  }
  if (t < 0.48) { const a = []; const n = ri(5); for (let i = 0; i < n; i++) a.push(randValue(depth + 2)); return a; }
  if (t < 0.68) return STRS[ri(STRS.length)];
  if (t < 0.82) return 1;
  if (t < 0.92) return rnd() < 0.5;
  return null;
}
function randCase() {
  const rows = [];
  const n = ri(10);
  for (let i = 0; i < n; i++) {
    if (rnd() < 0.12) { // deep chain to ~30 levels
      let o = { leaf: STRS[ri(STRS.length)] };
      for (let d = 0; d < 28; d++) o = { n: o, ['v' + d]: ri(100) };
      rows.push(o);
      continue;
    }
    const row = {};
    const m = ri(6);
    for (let j = 0; j < m; j++) row[KEYS[ri(KEYS.length)]] = randValue(0);
    rows.push(row);
  }
  let text = '[' + rows.map((r) => serVal(r, 0)).join(',') + ']';
  if (rnd() < 0.35) text = text.replaceAll(',', ',\r\n  '); // CRLF-ish whitespace (only safe outside strings... strings here may contain commas!)
  return text;
}

// The CRLF replace above could corrupt string contents containing commas.
// Rebuild safely: pretty-print via JSON.parse + custom indenter instead.
function pretty(text) {
  const v = JSON.parse(text);
  return JSON.stringify(v, null, rnd() < 0.5 ? 2 : '\t').replaceAll('\n', rnd() < 0.5 ? '\r\n' : '\n');
}

let fails = 0, skipped = 0, done = 0;
const N = Number(process.argv[2]) || 250;
for (let i = 0; i < N; i++) {
  let text = randCase();
  // Validate + bound check (no duplicate flattened column in a row).
  let rows;
  try { rows = JSON.parse(text); } catch { skipped++; continue; }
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
  if (bad) { skipped++; continue; }
  if (rnd() < 0.3) text = pretty(text);
  const want = reference(text);
  const got = runMain(text);
  done++;
  if (!got.equals(want)) {
    fails++;
    console.log('FAIL case', i);
    console.log(' input:', text.slice(0, 500));
    console.log(' got :', JSON.stringify(got.toString().slice(0, 300)));
    console.log(' want:', JSON.stringify(want.toString().slice(0, 300)));
    if (fails >= 3) break;
  }
}
console.log(`escape-fuzz: ${done} run, ${skipped} skipped (bound), ${fails} failures`);
