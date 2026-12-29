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

  const colourOf = g => g & 15;    // low 4 bits: colour (0 = empty). The rest: how light it is, only for looks.

  function create(level) {
    return {
      grid: level.grid.slice(),
      columns: level.columns.map(c => c.map(b => ({ ...b }))),
      slots: Array(level.slots).fill(null),
      turn: 0, tick: 0, left: level.grid.reduce((n, g) => n + (g ? 1 : 0), 0),
      status: 'playing', moving: false, done: 0, // done: buckets filled so far
      taken: [], filled: [],
    };
  }

  function clone(s) {
    return {
      ...s, grid: s.grid.slice(),
      columns: s.columns.map(c => c.map(b => ({ ...b }))),
      slots: s.slots.map(b => b && { ...b }), taken: [], filled: [],
    };
  }

  // How far round the belt a slot is. 0 is the picture's left edge; 0..RUN is under the picture.
  const slotPos = (s, i) => (s.turn + i * LOOP / s.slots.length) % LOOP;

  // A padlocked bucket (lock: n) opens once n buckets have been filled.
  const locked = (s, b) => Math.max(0, (b.lock || 0) - s.done);
  const canRelease = (s, col) => !!(s.columns[col] && s.columns[col].length && !locked(s, s.columns[col][0]));

  // Put the front bucket of a column on the free space that will reach the picture soonest.
  function release(s, col) {
    if (s.status !== 'playing' || !canRelease(s, col)) return -1;
    let best = -1;
    s.slots.forEach((b, i) => {
      if (!b && (best < 0 || slotPos(s, i) > slotPos(s, best))) best = i;
    });
    if (best < 0) return -1;
    s.slots[best] = { ...s.columns[col].shift(), hop: HOP };
    return best;
  }

  function fall(s) {
    const g = s.grid;
    let moved = false;
    for (let y = H - 2; y >= 0; y--) {
      const ltr = Math.imul(s.tick * 13 + y * 7, 0x9E3779B1) >>> 31;
      for (let k = 0; k < W; k++) {
        const x = ltr ? k : W - 1 - k, i = y * W + x;
        if (!g[i]) continue;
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
    s.taken = []; s.filled = [];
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
        if (colourOf(s.grid[floor + x]) !== b.colour) continue;
        s.taken.push({ x, slot: i, grain: s.grid[floor + x] });
        s.grid[floor + x] = 0;
        b.need--; gulp--; s.left--;
      }
      if (!b.need) { s.filled.push({ slot: i, bucket: b }); s.slots[i] = null; s.done++; }
    });
    s.moving = fall(s);
    if (!s.left) s.status = 'won';
    else if (!s.moving && isStuck(s)) s.status = 'stuck';
  }

  // Stuck: nothing on the belt matches any sand along the bottom, and no other bucket can be sent.
  function isStuck(s) {
    if (s.slots.some(b => !b) && s.columns.some((_, c) => canRelease(s, c))) return false;
    const want = new Set(s.slots.filter(Boolean).map(b => b.colour));
    for (let x = 0; x < W; x++) if (want.has(colourOf(s.grid[(H - 1) * W + x]))) return false;
    return true;
  }

  const api = { W, H, RUN, R, BEND, LOOP, HOP, colourOf, create, clone, slotPos, locked, canRelease, release, step };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
