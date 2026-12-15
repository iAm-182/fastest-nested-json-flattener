# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun · u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/iAm-182/fastest-nested-json-flattener/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/iAm-182/fastest-nested-json-flattener/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty [Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce):
flatten a JSON array of objects into a dotted-column CSV table in pure
Node.js 22 (standard library only), least CPU time wins.

Run as `node main.ts` (a one-line shim into `main.mjs`, which avoids the
TypeScript type-stripping transform cost at startup). Reads the single
`.in` file from `MAKEFUN_INPUT_DIR` (default `/input`) and writes the
matching `.out` file to `MAKEFUN_OUTPUT_DIR` (default `/output`).

## Approach

- One `JSON.parse`; a path trie interns every dotted column name once, so
  repeated row shapes never rebuild or re-hash long column names. Column
  identity is the dotted name itself, so a key holding a dot (`"user.name"`)
  and the nested path `user.name` share one column.
- Cells are formatted during the walk: CSV quoting decided by fast
  `indexOf` scans (quote only on comma, quote, LF or CR; inner quotes
  doubled), arrays via `JSON.stringify` with a branch that skips the
  doubling scan when no quote is present, numbers via `String`.
- Each row stores sparse (column, cell) pairs. After the columns are
  sorted in JavaScript's default string order, pairs are remapped and
  insertion-sorted, then emitted as sparse comma runs; dense rows take a
  reusable dense-array join instead.
- Output rows accumulate as rope strings and are joined and written in
  ~64 KiB chunks, bounding rope depth and copies.

`harness.mjs` grades against the kit's public examples, fuzzes against a
slow reference implementation, and benchmarks whole-process runs;
`fuzz2.mjs` adds escape-torture fuzzing (random `\uXXXX` escapes, CRLF
whitespace, 32-level nesting, dotted-key collisions). The `bench*.mjs`
files record the variant A/B measurements behind the design choices.

MIT licensed.
