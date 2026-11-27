// Entry for make.fun bounty diff-speed-01-run-20261126: a drop-in faster solve.js whose
// run(input) returns exactly makefun-diff 1.0.0's patch for every input.
//
// Speed-ups over the house baseline (same output, same tie-breaks):
// - lines are interned to integers once per case, so the search compares ints, not strings;
// - the Myers search keeps one Int32Array of furthest-x per diagonal per d, with no path
//   objects or linked lists; the edit script is reconstructed by backtracking through the
//   recorded arrays, applying makefun-diff's exact candidate rule (the furthest point into
//   the old text wins, the deletion on a tie, no diagonal pruning).

/** makefun-diff 1.0.0's answer for one case's input. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const map = new Map();          // part with "\n"  -> id
  const lastMap = new Map();      // part without "\n" (a final line with no newline) -> id
  const texts = [];               // id -> the part (without the newline)
  const isLast = [];              // id -> true when the line ends its text with no newline
  let nextId = 0;
  const idOf = (part, last) => {
    const m = last ? lastMap : map;
    let id = m.get(part);
    if (id === undefined) { id = nextId++; m.set(part, id); texts[id] = part; isLast[id] = last; }
    return id;
  };
  const tokenize = (text) => {
    const parts = text.split('\n');
    const last = parts.length - 1;
    const ids = new Int32Array(text === '' ? 0 : parts.length - (parts[last] === '' ? 1 : 0));
    let w = 0;
    for (let i = 0; i < last; i++) ids[w++] = idOf(parts[i], false);
    if (parts[last] !== '') ids[w++] = idOf(parts[last], true);
    return ids;
  };

  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;

  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;

  // Myers's greedy search (after jsdiff 9.0.0's base.js, makefun-diff's tie-breaks) over the
  // lines between the prefix and the suffix. vals[d] holds each diagonal's furthest oldPos
  // (the last old line consumed, -1 for none); def[d] says the diagonal had a candidate.
  const an = a.subarray(prefix, n - suffix);
  const bn = b.subarray(prefix, m - suffix);
  const anLen = an.length;
  const bnLen = bn.length;
  const maxEdit = anLen + bnLen;

  const off = [0];
  // Snapshots of every d's furthest-x row live in one growing buffer (off[d] starts row d,
  // width 2d+1), so the search allocates a handful of typed arrays, not one pair per d.
  let cap = 4096;
  let valsBuf = new Int32Array(cap);
  let defBuf = new Uint8Array(cap);
  const grow = (need) => {
    if (need <= cap) return;
    let nc = cap;
    while (nc < need) nc *= 2;
    const nv = new Int32Array(nc); nv.set(valsBuf); valsBuf = nv;
    const nd = new Uint8Array(nc); nd.set(defBuf); defBuf = nd;
    cap = nc;
  };
  // d = 0: the base path on diagonal 0, furthest along every line equal in both.
  {
    let x = -1;
    let y = -1;
    while (x + 1 < anLen && y + 1 < bnLen && an[x + 1] === bn[y + 1]) { x++; y++; }
    valsBuf[0] = x;
    defBuf[0] = 1;
  }
  let D = -1;   // the d of the first path to reach both ends
  let K = 0;    // its diagonal
  let endX = 0; // its furthest oldPos
  if (valsBuf[0] + 1 >= anLen && valsBuf[0] + 1 >= bnLen) { D = 0; K = 0; endX = valsBuf[0]; }
  if (D < 0) {
    for (let d = 1; d <= maxEdit && D < 0; d++) {
      const pw = off[d - 1];   // previous d's row start
      grow(off[d - 1] + 2 * (d - 1) + 1 + 2 * d + 1);
      const row = off[d - 1] + 2 * (d - 1) + 1; // this d's row start
      off[d] = row;
      const lim = d - 1;
      for (let k = -d; k <= d && D < 0; k += 2) {
        const km = k - 1;
        const kp = k + 1;
        const canRemove = km >= -lim && km <= lim && defBuf[km + lim + pw] === 1 && valsBuf[km + lim + pw] + 1 < anLen;
        const canAdd = kp >= -lim && kp <= lim && defBuf[kp + lim + pw] === 1 && valsBuf[kp + lim + pw] - k < bnLen;
        if (!canRemove && !canAdd) continue;
        const byDeletion = canRemove ? valsBuf[km + lim + pw] + 1 : -2;
        const byInsertion = canAdd ? valsBuf[kp + lim + pw] : -2;
        let x;
        let opDel;
        if (byDeletion >= byInsertion) { x = byDeletion; opDel = true; } else { x = byInsertion; opDel = false; }
        let y = x - k;
        while (x + 1 < anLen && y + 1 < bnLen && an[x + 1] === bn[y + 1]) { x++; y++; }
        valsBuf[k + d + row] = x;
        defBuf[k + d + row] = 1;
        if (x + 1 >= anLen && y + 1 >= bnLen) { D = d; K = k; endX = x; }
      }
    }
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');

  // Backtrack the first path to reach both ends: per d, one edit (the candidate rule's choice)
  // then the run of lines equal in both (the snake). Steps come out newest first.
  const steps = []; // { del, s } — one edit of kind del/insert, then a keep run of s lines
  {
    let d = D;
    let k = K;
    let x = endX;
    while (d > 0) {
      const pw = off[d - 1];
      const lim = d - 1;
      const km = k - 1;
      const kp = k + 1;
      const canRemove = km >= -lim && km <= lim && defBuf[km + lim + pw] === 1 && valsBuf[km + lim + pw] + 1 < anLen;
      const canAdd = kp >= -lim && kp <= lim && defBuf[kp + lim + pw] === 1 && valsBuf[kp + lim + pw] - k < bnLen;
      const byDeletion = canRemove ? valsBuf[km + lim + pw] + 1 : -2;
      const byInsertion = canAdd ? valsBuf[kp + lim + pw] : -2;
      let x0;
      let del;
      if (byDeletion >= byInsertion) { x0 = byDeletion; del = true; } else { x0 = byInsertion; del = false; }
      steps.push({ del, s: x - x0 });
      x = del ? valsBuf[km + lim + pw] : valsBuf[kp + lim + pw];
      k = del ? km : kp;
      d--;
    }
    steps.push({ edit: false, s: x + 1 }); // the base path's snake: from oldPos -1, no edit
  }
  steps.reverse();

  // The runs of the whole script: [{ kind, count }] in order, KEEP/DELETE/INSERT.
  const runs = [];
  if (prefix > 0) runs.push(0, prefix); // flat pairs: kind (0 keep, 1 del, 2 ins), count
  {
    let pending = -1; // -1 none, else kind of the open run
    let count = 0;
    const flush = () => { if (pending >= 0) { runs.push(pending, count); pending = -1; count = 0; } };
    for (const st of steps) {
      if (st.edit === false) { // the base path's snake only: a keep run
        if (st.s > 0) runs.push(0, st.s);
        continue;
      }
      const kind = st.del ? 1 : 2;
      if (pending !== kind) { flush(); pending = kind; }
      count += 1;
      if (st.s > 0) { // the snake after it
        flush();
        runs.push(0, st.s);
      }
    }
    flush();
  }
  if (suffix > 0) runs.push(0, suffix);

  // The change runs: each a stretch of deletions and insertions between two kept lines.
  const chO = []; const chP = []; const chDels = []; const chIns = [];
  let o = 0, p = 0, deleted = 0, inserted = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const kind = runs[i], cnt = runs[i + 1];
    if (kind === 0) { o += cnt; p += cnt; continue; }
    const ci = chO.length - 1;
    if (ci < 0 || chO[ci] + chDels[ci] !== o || chP[ci] + chIns[ci] !== p) {
      chO.push(o); chP.push(p); chDels.push(0); chIns.push(0);
    }
    const t = chO.length - 1;
    if (kind === 1) { chDels[t] += cnt; o += cnt; deleted += cnt; }
    else { chIns[t] += cnt; p += cnt; inserted += cnt; }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const CONTEXT = 3;
  const hunkOf = new Int32Array(chO.length);
  let hunks = 0;
  for (let i = 0; i < chO.length; i++) {
    if (i > 0 && chO[i] - (chO[i - 1] + chDels[i - 1]) <= 2 * CONTEXT) hunkOf[i] = hunks - 1;
    else { hunkOf[i] = hunks; hunks++; }
  }

  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks} deleted=${deleted} inserted=${inserted}\n`];
  let i = 0;
  while (i < chO.length) {
    const h = hunkOf[i];
    let j = i;
    while (j + 1 < chO.length && hunkOf[j + 1] === h) j++;
    const first = i, lastC = j;
    const oldStart = Math.max(0, chO[first] - CONTEXT);
    const newStart = chP[first] - (chO[first] - oldStart);
    const after = Math.min(CONTEXT, n - (chO[lastC] + chDels[lastC]));
    const oldEnd = chO[lastC] + chDels[lastC] + after;
    const newEnd = chP[lastC] + chIns[lastC] + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let cIdx = first; cIdx <= lastC; cIdx++) {
      for (; at < chO[cIdx]; at++) out.push(writtenLine(a[at], '=', texts, isLast));
      for (let q = 0; q < chDels[cIdx]; q++) out.push(writtenLine(a[chO[cIdx] + q], '-', texts, isLast));
      for (let q = 0; q < chIns[cIdx]; q++) out.push(writtenLine(b[chP[cIdx] + q], '+', texts, isLast));
      at = chO[cIdx] + chDels[cIdx];
    }
    for (; at < oldEnd; at++) out.push(writtenLine(a[at], '=', texts, isLast));
    i = j + 1;
  }
  return out.join('');
}

/** A line as the patch writes it: op + part + "\n", and "%\n" after a line with no newline. */
function writtenLine(id, op, texts, isLast) {
  const part = texts[id];
  return isLast[id] ? `${op}${part}\n%\n` : `${op}${part}\n`;
}
