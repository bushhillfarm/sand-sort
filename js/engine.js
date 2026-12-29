// Sand Sort rules. No drawing in here, so the same code runs in the browser and in the tests.
// Everything is deterministic: the same taps at the same ticks always give the same result.
(function (root) {
  const W = 80, H = 80;            // the sand picture, in grains
  const RUN = 80, R = 8;           // belt: straight length and corner radius, in grains
  const BEND = Math.PI * R;
  const LOOP = 2 * RUN + 2 * BEND; // once round the belt
  const SPEED = 0.5;               // grains travelled per tick (60 ticks a second)
  const MOUTH = 5;                 // half the width of a bucket's opening
  const GULP = 3;                  // most grains one bucket takes per tick
  const HOP = 18;                  // ticks a bucket spends jumping onto the belt

  const FROZEN = 128;              // added to a grain that is held in ice: it can't fall or be collected

  const colourOf = g => g & 15;    // low 4 bits: colour (0 = empty). The next 3: how light it is, only for looks.

  function create(level) {
    return {
      grid: level.grid.slice(),
      columns: level.columns.map(c => c.map(b => ({ ...b }))),
      slots: Array(level.slots).fill(null),
      ice: (level.ice || []).map(b => ({ ...b, open: false })), // blocks: { x0, y0, x1, y1, melt }
      turn: 0, tick: 0, left: level.grid.reduce((n, g) => n + (g ? 1 : 0), 0),
      status: 'playing', moving: false, done: 0, // done: buckets filled so far
      taken: [], filled: [], thawed: [],
    };
  }

  function clone(s) {
    return {
      ...s, grid: s.grid.slice(),
      columns: s.columns.map(c => c.map(b => ({ ...b }))),
      slots: s.slots.map(b => b && { ...b }), ice: s.ice.map(b => ({ ...b })), taken: [], filled: [], thawed: [],
    };
  }

  // How far round the belt a slot is. 0 is the picture's left edge; 0..RUN is under the picture.
  const slotPos = (s, i) => (s.turn + i * LOOP / s.slots.length) % LOOP;

  // A padlocked bucket (lock: n) opens once n buckets have been filled.
  const locked = (s, b) => Math.max(0, (b.lock || 0) - s.done);
  const free = s => s.slots.reduce((n, b) => n + (b ? 0 : 1), 0);

  // The columns that go when this one is tapped: itself, plus its partner if the front bucket is roped to another.
  // Empty if it can't go yet (padlocked, or its partner isn't at the front).
  function going(s, col) {
    const b = s.columns[col] && s.columns[col][0];
    if (!b || locked(s, b)) return [];
    if (!b.rope) return [col];
    const mate = s.columns[b.mate][0];
    return mate && mate.rope === b.rope ? [col, b.mate] : [];
  }
  const canRelease = (s, col) => { const n = going(s, col).length; return n > 0 && free(s) >= n; };

  // Put the front bucket (or roped pair) on the free spaces that will reach the picture soonest.
  // Returns what went where: [{ col, slot }], or an empty list.
  function release(s, col) {
    if (s.status !== 'playing' || !canRelease(s, col)) return [];
    return going(s, col).map(c => {
      let best = -1;
      s.slots.forEach((b, i) => {
        if (!b && (best < 0 || slotPos(s, i) > slotPos(s, best))) best = i;
      });
      s.slots[best] = { ...s.columns[c].shift(), hop: HOP };
      return { col: c, slot: best };
    });
  }

  function fall(s) {
    const g = s.grid;
    let moved = false;
    for (let y = H - 2; y >= 0; y--) {
      const ltr = Math.imul(s.tick * 13 + y * 7, 0x9E3779B1) >>> 31;
      for (let k = 0; k < W; k++) {
        const x = ltr ? k : W - 1 - k, i = y * W + x;
        if (!g[i] || g[i] & FROZEN) continue;
        const below = i + W;
        let to = -1;
        if (!g[below]) to = below;
        else {
          const d = Math.imul(s.tick * 31 + x * 17 + y * 101, 0x9E3779B1) >>> 31 ? 1 : -1; // scattered, but repeatable
          if (x + d >= 0 && x + d < W && !g[below + d]) to = below + d;
          else if (x - d >= 0 && x - d < W && !g[below - d]) to = below - d;
        }
        if (to >= 0) { g[to] = g[i]; g[i] = 0; moved = true; }
      }
    }
    return moved;
  }

  function step(s) {
    s.taken = []; s.filled = []; s.thawed = [];
    if (s.status !== 'playing') return;
    s.tick++;
    s.turn = (s.turn + SPEED) % LOOP;
    const floor = (H - 1) * W;
    s.slots.forEach((b, i) => {
      if (!b) return;
      if (b.hop > 0) { b.hop--; return; }
      let p = slotPos(s, i);
      if (p > LOOP - MOUTH) p -= LOOP;
      if (p > RUN + MOUTH) return;
      let gulp = GULP;
      const lo = Math.max(0, Math.ceil(p - MOUTH)), hi = Math.min(W - 1, Math.floor(p + MOUTH));
      for (let x = lo; x <= hi && gulp && b.need; x++) {
        if (colourOf(s.grid[floor + x]) !== b.colour || s.grid[floor + x] & FROZEN) continue;
        s.taken.push({ x, slot: i, grain: s.grid[floor + x] });
        s.grid[floor + x] = 0;
        b.need--; gulp--; s.left--;
      }
      if (!b.need) { s.filled.push({ slot: i, bucket: b }); s.slots[i] = null; s.done++; }
    });
    for (const b of s.ice) if (!b.open && s.done >= b.melt) {
      b.open = true; s.thawed.push(b);
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) s.grid[y * W + x] &= ~FROZEN;
    }
    s.moving = fall(s);
    if (!s.left) s.status = 'won';
    else if (!s.moving && isStuck(s)) s.status = 'stuck';
  }

  // Stuck: nothing on the belt matches any sand along the bottom, and no other bucket can be sent.
  function isStuck(s) {
    if (s.columns.some((_, c) => canRelease(s, c))) return false;
    const want = new Set(s.slots.filter(Boolean).map(b => b.colour));
    for (let x = 0; x < W; x++) {
      const g = s.grid[(H - 1) * W + x];
      if (!(g & FROZEN) && want.has(colourOf(g))) return false;
    }
    return true;
  }

  const api = { W, H, RUN, R, BEND, LOOP, HOP, FROZEN, colourOf, free, going, create, clone, slotPos, locked, canRelease, release, step };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
