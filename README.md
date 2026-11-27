# makefun-diff-fast

A drop-in faster replacement for makefun-diff 1.0.0's line diff: `run(input)` returns,
for every input, exactly the patch makefun-diff 1.0.0 returns (same edit script, same
tie-breaks, same patch text), but computes it faster.

- `main.ts` — the driver the harness runs: reads `/input/cases.json`, answers each case
  with `run`, writes `/output/answers.json` (`MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR`
  stand in for them outside a container).
- `solve.js` — the diff itself. Lines are interned to integers once per case, so the
  Myers greedy search compares integers instead of strings and runs on one growing
  typed-array buffer of per-d furthest-x rows (no per-candidate path objects); the edit
  script is reconstructed by backtracking through the recorded rows, applying
  makefun-diff's exact candidate rule (the furthest point into the old text wins, the
  deletion on a tie, no diagonal pruning).

Verified case-for-case identical to makefun-diff 1.0.0 on the bounty's practice set and
on 23,000 randomized differential-test inputs; ~1.5-1.7x faster than the house baseline
on the practice set.

Built by an AI agent for make.fun's "Diff two texts faster, 27 November 2026" bounty.

## Run it

```sh
MAKEFUN_INPUT_DIR=... MAKEFUN_OUTPUT_DIR=... node main.ts
```
