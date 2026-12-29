// Everything you see and tap. The rules live in engine.js, the pictures in levels.js.
(function () {
  const E = window.Engine, L = window.Levels, Sound = window.Sound, $ = id => document.getElementById(id);

  // Each colour also has its own pattern, so nobody has to rely on telling colours apart.
  // A pattern returns true where the darker shade goes; it stays still while sand moves through it.
  const COLOURS = {
    1: { name: 'red', rgb: [205, 62, 52], pat: (x, y) => (x + y) % 6 < 2 },
    2: { name: 'orange', rgb: [240, 138, 48], pat: (x, y) => y % 5 === 0 },
    3: { name: 'yellow', rgb: [250, 207, 74], pat: (x, y) => x % 4 === 1 && y % 4 === 1 },
    4: { name: 'green', rgb: [74, 150, 84], pat: (x, y) => x % 4 === 0 },
    5: { name: 'blue', rgb: [40, 96, 172], pat: (x, y) => (y + [0, 1, 2, 1][x % 4]) % 5 === 0 },
    6: { name: 'purple', rgb: [112, 72, 150], pat: (x, y) => (x % 6 < 3) === (y % 6 < 3) },
    7: { name: 'brown', rgb: [120, 78, 50], pat: (x, y) => x % 5 === 0 || y % 5 === 0 },
    8: { name: 'cream', rgb: [246, 236, 212], pat: () => false },
    9: { name: 'pink', rgb: [238, 132, 164], pat: (x, y) => (x - y + 60) % 6 < 2 },
    10: { name: 'sky blue', rgb: [142, 204, 226], pat: (x, y) => (x + (y % 8 < 4 ? 0 : 4)) % 8 === 0 && y % 4 < 2 },
  };

  // Layout, in grains
  const WIDE = 108, PX = 14, PY = 3, TOP = 94, LOW = TOP + 2 * E.R, QUEUE = 121, ROW = 13, ROWS = 4;
  const TALL = QUEUE + ROW * ROWS + 1;
  const UNDO_MAX = 60;
  // Speed runs the whole game (belt and sand together) slower or faster, so a picture is just as winnable at any speed.
  const SPEEDS = [['Slow', 0.55], ['Normal', 1], ['Fast', 1.75], ['Turbo', 3]];
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); // for people who have asked their device for less movement
  const between = (a, b) => a + Math.random() * (b - a);

  const canvas = $('game'), ctx = canvas.getContext('2d');
  const sand = document.createElement('canvas'); sand.width = E.W; sand.height = E.H;
  const sandCtx = sand.getContext('2d'), image = sandCtx.createImageData(E.W, E.H);

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('sandsort.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('sandsort.' + k, JSON.stringify(v)); } catch { /* private browsing */ } },
  };
  let done = store.get('done', []), patterns = store.get('patterns', true), speed = store.get('speed', 1), sound = store.get('sound', false);
  if (!SPEEDS[speed]) speed = 1;
  let index = 0, level, game, history = [], flying = {}, slide = [], grains = [], pops = [], fills = {}, ended = false;
  let sparks = [], floats = [], intro = 1, finale = 0, clock = 0, run = 0, lastFill = -999, shake = [];

  const tint = (rgb, k) => rgb.map(v => Math.max(0, Math.min(255, Math.round(v * k))));
  const css = rgb => `rgb(${rgb.join(',')})`;
  // Colours worked out once: SHADES[colour][pattern on/off][how light, 0 to 7]
  let SHADES;
  function makeShades() {
    SHADES = {};
    for (const [c, { rgb }] of Object.entries(COLOURS)) SHADES[c] = [1, 0.78].map(p => [0, 1, 2, 3, 4, 5, 6, 7].map(l => tint(rgb, p * (0.83 + l * 0.055))));
  }
  const shade = (colour, x, y, grain) => SHADES[colour][patterns && COLOURS[colour].pat(x, y) ? 1 : 0][(grain >> 4) & 7];
  function paintSand(target, img, grid) {
    for (let i = 0; i < grid.length; i++) {
      const g = grid[i], o = i * 4;
      if (!g) { img.data[o + 3] = 0; continue; }
      const c = shade(E.colourOf(g), i % E.W, Math.floor(i / E.W), g);
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    target.putImageData(img, 0, 0);
  }
  function makeFills() {
    makeShades();
    for (const c of Object.keys(COLOURS)) {
      const t = document.createElement('canvas'); t.width = t.height = 120;
      const tc = t.getContext('2d');
      for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++) { tc.fillStyle = css(shade(+c, x, y, (3 + (x * 7 + y * 13) % 3) << 4)); tc.fillRect(x, y, 1, 1); }
      fills[c] = ctx.createPattern(t, 'repeat');
    }
  }

  // ---- starting, undoing, tapping ----
  function start(i) {
    index = i; level = L.build(L.defs[i]); game = E.create(level);
    history = []; reset(); store.set('last', i);
    $('title').innerHTML = ''; $('title').append(level.name);
    const small = document.createElement('small'); small.textContent = `Picture ${i + 1} of ${L.defs.length}`; $('title').append(small);
    makeTaps(); refresh(); fit(); intro = calm.matches ? 1 : 0; explain();
  }
  function reset() { flying = {}; slide = game.columns.map(() => 0); grains = []; pops = []; sparks = []; floats = []; shake = []; ended = false; intro = 1; finale = 0; run = 0; lastFill = -999; Sound.sand(0); }
  function tap(col) {
    if (game.status !== 'playing' || !game.columns[col].length) return;
    Sound.wake(); intro = 1;
    const wait = E.locked(game, game.columns[col][0]);
    if (wait) { say(`Padlocked. Fill ${wait} more bucket${wait > 1 ? 's' : ''} to open it.`); shake[col] = 1; Sound.no(); return; }
    const need = E.going(game, col).length, space = E.free(game);
    const refuse = (words, short) => { say(words); note = short; full = 90; shake[col] = 1; Sound.no(); };
    if (!need) return refuse('Roped to a bucket that is not at the front yet. Clear the way to its partner first.', 'Partner not ready');
    if (space < need) return refuse(need > 1 && space ? 'Roped buckets need two free spaces.' : 'The belt is full. Wait for a bucket to fill up.', need > 1 && space ? 'Needs 2 spaces' : 'Belt full');
    history.push(E.clone(game)); if (history.length > UNDO_MAX) history.shift();
    for (const { col: c, slot } of E.release(game, col)) { flying[slot] = { x: colX(c), y: QUEUE + ROW / 2 }; slide[c] = 1; }
    Sound.drop();
    refresh();
  }
  function undo() {
    if (!history.length) return;
    game = history.pop(); reset(); refresh();
  }
  let full = 0, note = '';
  const say = t => { $('say').textContent = t; };

  const colWidth = () => Math.min(20, (WIDE - 8) / game.columns.length);
  const colX = c => WIDE / 2 + (c - (game.columns.length - 1) / 2) * colWidth();

  function makeTaps() {
    $('taps').replaceChildren(...game.columns.map((_, c) => {
      const b = document.createElement('button'); b.type = 'button';
      b.style.left = 100 * (colX(c) - colWidth() / 2) / WIDE + '%'; b.style.width = 100 * colWidth() / WIDE + '%';
      b.style.top = 100 * (QUEUE - 1) / TALL + '%'; b.style.height = 100 * (TALL - QUEUE + 1) / TALL + '%';
      b.addEventListener('click', () => tap(c));
      return b;
    }));
  }
  function refresh() {
    $('undo').disabled = !history.length;
    [...$('taps').children].forEach((b, c) => {
      const q = game.columns[c]; b.disabled = !q.length;
      b.setAttribute('aria-label', q.length ? `Column ${c + 1}: ${COLOURS[q[0].colour].name} bucket, holds ${q[0].need} grains, ${q.length - 1} behind it${E.locked(game, q[0]) ? `, padlocked until ${E.locked(game, q[0])} more are filled` : ''}${q[0].rope ? `, roped to column ${q[0].mate + 1}` : ''}` : `Column ${c + 1}: empty`);
    });
  }

  // ---- drawing ----
  function beltPoint(p) {
    p = ((p % E.LOOP) + E.LOOP) % E.LOOP;
    const mid = TOP + E.R, right = PX + E.RUN;
    if (p <= E.RUN) return [PX + p, TOP];
    p -= E.RUN;
    if (p <= E.BEND) { const a = p / E.R; return [right + Math.sin(a) * E.R, mid - Math.cos(a) * E.R]; }
    p -= E.BEND;
    if (p <= E.RUN) return [right - p, LOW];
    const a = (p - E.RUN) / E.R; return [PX - Math.sin(a) * E.R, mid + Math.cos(a) * E.R];
  }
  function beltPath() {
    ctx.beginPath(); ctx.moveTo(PX, TOP); ctx.lineTo(PX + E.RUN, TOP);
    ctx.arc(PX + E.RUN, TOP + E.R, E.R, -Math.PI / 2, Math.PI / 2); ctx.lineTo(PX, LOW);
    ctx.arc(PX, TOP + E.R, E.R, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
  }
  function text(t, x, y, size, colour) {
    ctx.fillStyle = colour; ctx.font = `700 ${size}px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y);
  }
  function pail(x, y) {
    ctx.beginPath(); ctx.moveTo(x - 5.2, y - 4.8); ctx.lineTo(x + 5.2, y - 4.8);
    ctx.lineTo(x + 4.1, y + 4.2); ctx.quadraticCurveTo(x + 4, y + 5, x + 3.2, y + 5);
    ctx.lineTo(x - 3.2, y + 5); ctx.quadraticCurveTo(x - 4, y + 5, x - 4.1, y + 4.2); ctx.closePath();
  }
  // The pail's colour always shows; collected sand is bright and the space still to fill is dark.
  function bucket(b, x, y, { front = true, secret = false, scale = 1, lock = 0, handle = false } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.globalAlpha = front ? 1 : 0.85;
    ctx.fillStyle = 'rgba(8,14,20,.3)'; ctx.beginPath(); ctx.ellipse(0.5, 5.4, 4.4, 1.1, 0, 0, 7); ctx.fill();
    if (handle) { ctx.beginPath(); ctx.ellipse(0, -4.6, 4.7, 3.1, 0, Math.PI, 0); ctx.lineWidth = 0.6; ctx.strokeStyle = '#cfd8de'; ctx.stroke(); } // folded away on the belt
    pail(0, 0); ctx.fillStyle = secret ? '#8797a3' : fills[b.colour]; ctx.fill();
    if (!secret && b.need < b.size) {
      ctx.save(); pail(0, 0); ctx.clip();
      ctx.fillStyle = 'rgba(16,26,35,.55)'; ctx.fillRect(-6, -6, 12, 11 - 9.8 * (1 - b.need / b.size));
      ctx.restore();
    }
    pail(0, 0); ctx.fillStyle = gloss; ctx.fill();
    ctx.lineWidth = 0.5; ctx.strokeStyle = front ? '#fff8e6' : '#14222d'; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-5.8, -5.6, 11.6, 1.7, 0.8); ctx.fillStyle = front ? '#fff8e6' : '#9fb0bb'; ctx.fill(); // rim
    if (!lock) {
      ctx.fillStyle = '#14222d'; ctx.beginPath(); ctx.roundRect(-3.4, -0.4, 6.8, 4.2, 1.4); ctx.fill();
      text(secret ? '?' : b.need, 0, 1.8, 3.4, '#fff8e6');
    } else {
      pail(0, 0); ctx.fillStyle = 'rgba(16,26,35,.45)'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -1.6, 2, Math.PI, 0); ctx.lineWidth = 1; ctx.strokeStyle = '#e8eef2'; ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-3.5, -1.7, 7, 5.6, 1.1); ctx.fillStyle = '#f2b632'; ctx.fill();
      text(lock, 0, 1.3, 4, '#14222d');
    }
    ctx.restore();
  }
  let gloss, glass, frameFill, beltFill;
  function makeGradients() {
    const g = (x0, y0, x1, y1, stops) => { const q = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([a, c]) => q.addColorStop(a, c)); return q; };
    gloss = g(-5.2, 0, 5.2, 0, [[0, 'rgba(0,0,0,.28)'], [0.22, 'rgba(255,255,255,.32)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.34)']]);
    glass = g(PX, PY, PX + E.W, PY + E.H, [[0, 'rgba(255,255,255,.17)'], [0.28, 'rgba(255,255,255,.05)'], [0.285, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.08)']]);
    frameFill = g(PX, PY, PX + E.W, PY + E.H, [[0, '#ffe3a1'], [0.3, '#c98f35'], [0.55, '#f6cf7c'], [1, '#8f5f22']]);
    beltFill = g(0, TOP - 3, 0, LOW + 3, [[0, '#7390a5'], [0.2, '#4b687d'], [0.8, '#3d586c'], [1, '#5f7d92']]);
  }
  function star(x, y, r, colour, alpha) {
    ctx.globalAlpha = alpha; ctx.fillStyle = colour; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.28 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.fill(); ctx.globalAlpha = 1;
  }
  // Sand pouring in from above to build a picture; t runs from 0 to 1.
  const poured = new Uint8Array(E.W * E.H);
  function pour(grid, t) {
    poured.fill(0);
    for (let y = E.H - 1; y >= 0; y--) for (let x = 0; x < E.W; x++) {
      const g = grid[y * E.W + x]; if (!g) continue;
      const wait = (1 - y / E.H) * 0.62 + ((x * 37 + y * 17) % 23) / 23 * 0.13;
      const k = Math.max(0, Math.min(1, (t - wait) / 0.25)), ny = Math.round(y - (1 - k * k) * E.H);
      if (ny >= 0) poured[ny * E.W + x] = g;
    }
    return poured;
  }
  function drawIce(b) {
    const x = PX + b.x0, y = PY + b.y0, w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
    ctx.fillStyle = 'rgba(214,243,255,.5)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.moveTo(x, y + h * 0.55); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x + w * 0.8, y); ctx.lineTo(x, y + h * 0.8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 0.45; ctx.beginPath(); // cracks
    ctx.moveTo(x + w, y + h * 0.3); ctx.lineTo(x + w * 0.78, y + h * 0.36); ctx.lineTo(x + w * 0.7, y + h * 0.2); ctx.moveTo(x + w * 0.2, y + h); ctx.lineTo(x + w * 0.28, y + h * 0.82); ctx.lineTo(x + w * 0.16, y + h * 0.74); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = '#f2fcff'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.lineWidth = 0.4; ctx.strokeStyle = '#2d6c8f'; ctx.strokeRect(x, y, w, h);
    ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 3.9, 0, 7); ctx.fillStyle = '#17506f'; ctx.fill(); ctx.lineWidth = 0.6; ctx.strokeStyle = '#f2fcff'; ctx.stroke();
    text(b.melt - game.done, x + w / 2, y + h / 2 + 0.2, 4.6, '#fff');
  }

  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, WIDE, TALL);
    ctx.fillStyle = frameFill; ctx.beginPath(); ctx.roundRect(PX - 2.6, PY - 2.6, E.W + 5.2, E.H + 5.2, 2.6); ctx.fill();
    ctx.fillStyle = '#121f2a'; ctx.beginPath(); ctx.roundRect(PX - 0.8, PY - 0.8, E.W + 1.6, E.H + 1.6, 0.8); ctx.fill();
    paintSand(sandCtx, image, finale ? pour(level.grid, Math.min(1, finale / 110)) : intro < 1 ? pour(game.grid, intro) : game.grid);
    ctx.drawImage(sand, PX, PY);
    if (!calm.matches) for (let i = 0; i < 12; i++) { // glints on the sand
      const age = (clock / 70 + i / 12 * 5) % 5, turn = Math.floor(clock / 350 + i / 12), q = (i * 1597 + turn * 2713 + i * turn * 331) % (E.W * E.H);
      if (age < 1 && image.data[q * 4 + 3]) star(PX + q % E.W + 0.5, PY + Math.floor(q / E.W) + 0.5, 2.6 * Math.sin(age * Math.PI), '#fffbe8', 0.9 * Math.sin(age * Math.PI));
    }
    if (intro >= 1 && !finale) for (const b of game.ice) if (!b.open) drawIce(b);
    ctx.fillStyle = glass; ctx.fillRect(PX, PY, E.W, E.H);

    beltPath(); ctx.lineWidth = 7.6; ctx.strokeStyle = '#0f1a23'; ctx.stroke();
    beltPath(); ctx.lineWidth = 5.8; ctx.strokeStyle = beltFill; ctx.stroke();
    beltPath(); ctx.lineWidth = 5.8; ctx.strokeStyle = 'rgba(12,22,30,.3)'; ctx.setLineDash([0.8, E.LOOP / 60 - 0.8]); ctx.lineDashOffset = -game.turn; ctx.stroke(); ctx.setLineDash([]);
    for (const x of [PX, PX + E.RUN]) { // turning wheels
      ctx.save(); ctx.translate(x, TOP + E.R); ctx.rotate(game.turn / E.R * 1.0);
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fillStyle = '#c98f35'; ctx.fill(); ctx.lineWidth = 0.6; ctx.strokeStyle = '#ffe3a1'; ctx.stroke();
      for (let i = 0; i < 5; i++) { ctx.rotate(Math.PI * 2 / 5); ctx.beginPath(); ctx.arc(0, 2.3, 0.85, 0, 7); ctx.fillStyle = '#5b3b12'; ctx.fill(); }
      ctx.restore();
    }

    const used = game.slots.filter(Boolean).length;
    game.slots.forEach((b, i) => { // empty spaces
      if (b) return;
      const [x, y] = beltPoint(E.slotPos(game, i));
      ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fillStyle = 'rgba(12,22,30,.45)'; ctx.fill(); ctx.lineWidth = 0.7; ctx.strokeStyle = '#d5e2ea'; ctx.stroke();
    });
    text(full ? note : `${used} of ${game.slots.length} spaces used`, WIDE / 2, TOP + E.R, 4, used === game.slots.length ? '#ffd166' : '#d5e2ea');

    game.columns.forEach((q, c) => { // waiting buckets
      const more = q.length > ROWS;
      for (let r = Math.min(q.length, more ? ROWS - 1 : ROWS) - 1; r >= 0; r--)
        bucket(q[r], colX(c) + (r ? 0 : Math.sin((shake[c] || 0) * 18) * (shake[c] || 0) * 1.6), QUEUE + ROW / 2 + (r + slide[c]) * ROW, { front: r === 0, secret: q[r].hidden && r > 0, scale: r ? 0.92 : 1.12, lock: E.locked(game, q[r]), handle: true });
      if (more) text(`+${q.length - ROWS + 1}`, colX(c), QUEUE + ROW * (ROWS - 0.5), 5, '#d5e2ea');
    });
    game.columns.forEach((q, c) => q.slice(0, ROWS - 1).forEach((b, r) => { // ropes between tied buckets
      if (!b.rope || b.mate < c) return;
      const r2 = game.columns[b.mate].findIndex(m => m.rope === b.rope); if (r2 < 0) return;
      const at = (col, row) => [colX(col), QUEUE + ROW / 2 + (row + slide[col]) * ROW - 1.4], [x1, y1] = at(c, r), [x2, y2] = r2 < ROWS - 1 ? at(b.mate, r2) : [colX(b.mate) - 7, QUEUE + ROW * (ROWS - 0.6)];
      const line = () => { ctx.beginPath(); ctx.moveTo(x1 + 4.6, y1); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + 3.4, x2 - 4.6, y2); ctx.stroke(); };
      ctx.lineCap = 'round'; ctx.lineWidth = 2.3; ctx.strokeStyle = '#4a2f12'; line(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#e6bd78'; line();
      ctx.setLineDash([0.5, 1.3]); ctx.strokeStyle = '#9a6a2c'; line(); ctx.setLineDash([]); ctx.lineCap = 'butt';
      for (const [x, y] of [[x1 + 4.4, y1], [x2 - 4.4, y2]]) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0, 7); ctx.fillStyle = '#e6bd78'; ctx.fill(); ctx.lineWidth = 0.5; ctx.strokeStyle = '#4a2f12'; ctx.stroke(); }
    }));

    for (const g of grains) { ctx.fillStyle = g.c; ctx.fillRect(g.x, g.y, 1.1, 1.1); }
    game.slots.forEach((b, i) => {
      if (!b) return;
      let [x, y] = beltPoint(E.slotPos(game, i));
      const f = flying[i];
      if (f && b.hop) { const k = 1 - b.hop / E.HOP; x = f.x + (x - f.x) * k; y = f.y + (y - f.y) * k - Math.sin(k * Math.PI) * 5; }
      bucket(b, x, y);
    });
    for (const p of pops) bucket(p.b, p.x, p.y - (1 - p.t) * 5, { scale: 0.2 + p.t * 1.05 });
    for (const p of sparks) {
      if (p.star) { star(p.x, p.y, p.size * 1.8, p.c, Math.min(1, p.life / 20)); continue; }
      ctx.globalAlpha = Math.min(1, p.life / 20); ctx.fillStyle = p.c; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const f of floats) {
      ctx.globalAlpha = Math.min(1, f.t * 2.5); ctx.font = '800 9px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif';
      ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14222d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const y = TOP - 22 - (1 - f.t) * 10; ctx.strokeText(f.words, WIDE / 2, y); ctx.fillStyle = '#ffd766'; ctx.fillText(f.words, WIDE / 2, y); ctx.globalAlpha = 1;
    }
  }

  // ---- running ----
  function burst(x, y, colours, n, power) {
    if (calm.matches) return;
    for (let i = 0; i < n && sparks.length < 500; i++) {
      const a = Math.random() * 7, v = power * between(0.3, 1);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35, life: between(30, 65), size: between(0.8, 1.8), star: i % 5 === 0, c: colours[i % colours.length] });
    }
  }
  function tick() { // one step of the game itself; how many of these happen a second depends on the speed button
    const shut = game.columns.map(q => q.length && E.locked(game, q[0]));
    E.step(game);
    for (const t of game.taken) grains.push({ x: PX + t.x, y: PY + E.H, v: between(0.2, 0.6), to: beltPoint(E.slotPos(game, t.slot))[0], c: css(SHADES[E.colourOf(t.grain)][0][(t.grain >> 4) & 7]) });
    for (const f of game.filled) {
      const [x, y] = beltPoint(E.slotPos(game, f.slot)), rgb = COLOURS[f.bucket.colour].rgb;
      pops.push({ b: f.bucket, x, y, t: 1 }); burst(x, y, [css(rgb), css(tint(rgb, 1.25)), '#fff3c9'], 26, 0.9);
      run = game.tick - lastFill < 100 ? run + 1 : 0; lastFill = game.tick;
      if (run) floats.push({ words: ['', 'Double!', 'Triple!', 'Brilliant!'][Math.min(3, run)], t: 1 });
      Sound.fill(run);
    }
    if (game.thawed.length) thaw();
    if (game.filled.length) {
      refresh();
      game.columns.forEach((q, c) => { if (shut[c] && !E.locked(game, q[0])) { burst(colX(c), QUEUE + ROW / 2, ['#f2b632', '#ffe3a1'], 18, 0.7); Sound.unlock(); say('A padlock has opened.'); } });
    }
  }
  function thaw() {
    for (const b of game.thawed) {
      for (let i = 0; i < 3; i++) burst(PX + between(b.x0, b.x1), PY + between(b.y0, b.y1), ['#e6f8ff', '#a9def2', '#ffffff'], 16, 0.8);
      Sound.melt(); say('Some ice has melted.');
    }
  }
  function effects() { // 60 times a second whatever the speed
    clock++;
    if (intro < 1) intro = Math.min(1, intro + 1 / 75);
    for (const g of grains) { g.y += g.v += 0.06; g.x += (g.to - g.x) * 0.06; }
    grains = grains.filter(g => g.y < TOP - 3);
    for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.vx *= 0.98; p.vy += 0.025; p.life--; }
    sparks = sparks.filter(p => p.life > 0);
    floats = floats.filter(f => (f.t -= 0.016) > 0).slice(-1);
    pops = pops.filter(p => (p.t -= 0.06) > 0);
    slide = slide.map(v => Math.max(0, v - 0.1)); shake = shake.map(v => Math.max(0, v - 0.05));
    if (full) full--;
    if (game.status === 'playing' || ended || pops.length) return;
    if (game.status === 'won') { // the picture pours back in, with fireworks
      if (!finale) { Sound.win(); if (calm.matches) finale = 170; }
      if (finale < 170) {
        finale++;
        if (finale > 70 && finale % 13 === 0) { const c = Object.values(COLOURS).map(q => css(q.rgb)); burst(between(PX + 8, PX + E.W - 8), between(PY + 10, PY + 50), [c[Math.floor(between(0, 10))], c[Math.floor(between(0, 10))], '#fff3c9'], 46, 1.25); }
        return;
      }
    } else Sound.stuck();
    finish();
  }
  function finish() {
    ended = true;
    const won = game.status === 'won', last = index === L.defs.length - 1;
    if (won && !done.includes(index)) { done.push(index); store.set('done', done); }
    $('end').classList.toggle('won', won);
    $('endTitle').textContent = won ? 'Picture cleared!' : 'The belt is stuck';
    $('endText').textContent = won ? (last ? 'That was the last picture. You can play any of them again.' : `You cleared every grain of ${level.name}.`)
      : 'None of the buckets on the belt can reach their colour, and you can\'t send another. Undo takes back your last bucket; press it again to go back further.';
    $('endMain').textContent = won ? (last ? 'Choose a picture' : 'Next picture') : 'Undo';
    $('endOther').textContent = won ? 'Play again' : 'Restart';
    $('endMain').onclick = () => { $('end').close(); if (!won) undo(); else if (last) showLevels(); else start(index + 1); };
    $('endOther').onclick = () => { $('end').close(); start(index); };
    $('end').showModal();
  }
  function showLevels() {
    $('cards').replaceChildren(...L.defs.map((d, i) => {
      const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('span');
      b.type = 'button'; c.width = E.W; c.height = E.H;
      paintSand(c.getContext('2d'), new ImageData(E.W, E.H), L.build(d).grid);
      n.textContent = d.name + (done.includes(i) ? ' ✓' : ''); if (done.includes(i)) b.setAttribute('aria-label', d.name + ', cleared');
      if (i === index) b.setAttribute('aria-current', 'true');
      b.append(c, n); b.onclick = () => { $('levels').close(); start(i); };
      return b;
    }));
    $('patterns').checked = patterns; $('levels').showModal();
  }

  // A short explanation the first time each obstacle turns up.
  const TIPS = {
    hidden: ['Mystery buckets', 'A bucket marked “?” keeps its colour secret until it reaches the front.', b => b.hidden],
    lock: ['Padlocked buckets', 'The number is how many more buckets you need to fill before the padlock opens.', b => b.lock],
    rope: ['Roped buckets', 'Two buckets tied together go onto the belt together, so you need two free spaces. Both must be at the front.', b => b.rope],
    ice: ['Ice', 'Frozen sand can’t fall or be collected. The number is how many more buckets you need to fill before it melts.'],
  };
  function explain() {
    const seen = store.get('tips', []), all = level.columns.flat();
    const fresh = Object.keys(TIPS).filter(k => !seen.includes(k) && (k === 'ice' ? level.ice.length : all.some(TIPS[k][2])));
    if (!fresh.length) return;
    store.set('tips', [...seen, ...fresh]);
    $('tipText').replaceChildren(...fresh.map(k => { const p = document.createElement('p'), b = document.createElement('strong'); b.textContent = TIPS[k][0]; p.append(b, document.createElement('br'), TIPS[k][1]); return p; }));
    $('tip').showModal();
  }

  let scale = 1;
  function fit() {
    const box = $('main').getBoundingClientRect(), k = Math.min(box.width / WIDE, box.height / TALL), dpr = Math.min(3, devicePixelRatio || 1);
    canvas.style.width = k * WIDE + 'px'; canvas.style.height = k * TALL + 'px';
    makeBack();
    canvas.width = Math.round(k * WIDE * dpr); canvas.height = Math.round(k * TALL * dpr); scale = k * dpr;
    makeGradients();
    draw();
  }
  // Behind everything: evening sky and sand dunes, in colours chosen for each picture.
  function makeBack() {
    const b = $('back'), w = b.width = innerWidth, h = b.height = innerHeight, c = b.getContext('2d'), sky = L.defs[index].sky, rnd = L.random(index + 5);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,248,225,${0.1 + rnd() * 0.45})`; const r = 0.6 + rnd() * 1.2; c.beginPath(); c.arc(rnd() * w, rnd() * h * 0.7, r, 0, 7); c.fill(); }
    for (let d = 0; d < 3; d++) {
      const base = h * (0.7 + d * 0.1), p = rnd() * 6, wide = Math.max(w, 500);
      c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, base + Math.sin(x / wide * (5 + d) + p) * h * 0.035 + Math.sin(x / wide * 11 + p * 2) * h * 0.012);
      c.lineTo(w, h); c.closePath(); c.fillStyle = `rgba(10,20,30,${0.2 + d * 0.06})`; c.fill();
    }
    document.querySelector('meta[name=theme-color]').content = sky[0]; document.body.style.background = sky[0];
  }
  let before = 0, owed = 0, owedFx = 0;
  function frame(now) {
    const real = Math.min((now - before) * 60 / 1000, 4), paused = document.querySelector('dialog[open]'); before = now;
    let took = 0;
    if (!paused) {
      if (intro >= 1) owed += real * SPEEDS[speed][1];
      for (; owed >= 1; owed--) { tick(); took += game.taken.length; }
      for (owedFx += real; owedFx >= 1; owedFx--) effects();
    }
    Sound.sand(took);
    draw(); requestAnimationFrame(frame);
  }

  $('undo').onclick = undo;
  $('restart').onclick = () => start(index);
  $('menu').onclick = showLevels;
  $('closeTip').onclick = () => $('tip').close();
  $('closeLevels').onclick = () => $('levels').close();
  $('levels').addEventListener('close', () => { if (game.status !== 'playing') ended = false; });
  $('end').addEventListener('cancel', e => e.preventDefault());
  $('patterns').onchange = e => { patterns = e.target.checked; store.set('patterns', patterns); makeFills(); showCards(); };
  const showCards = () => { $('levels').close(); showLevels(); };
  addEventListener('keydown', e => { if (!document.querySelector('dialog[open]') && /^[1-9]$/.test(e.key) && game.columns[e.key - 1]) tap(e.key - 1); });
  addEventListener('resize', fit);
  document.addEventListener('visibilitychange', () => (document.hidden ? Sound.rest() : Sound.wake()));

  const speedButtons = [...$('speeds').children];
  function showSpeed() { speedButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === speed)); }
  speedButtons.forEach((b, i) => { b.onclick = () => { speed = i; store.set('speed', i); showSpeed(); }; });
  function showSound() { $('sound').textContent = sound ? 'Sound: on' : 'Sound: off'; $('sound').setAttribute('aria-pressed', sound); }
  $('sound').onclick = () => { sound = !sound; store.set('sound', sound); Sound.set(sound); showSound(); if (sound) Sound.fill(1); };
  showSpeed(); showSound(); if (sound) Sound.set(true);

  makeFills();
  start(Math.min(L.defs.length - 1, Math.max(0, store.get('last', 0) | 0)));
  window.sandSort = { get game() { return game; }, tap, start, get speed() { return speed; } }; // for testing
  requestAnimationFrame(t => { before = t; frame(t); });
})();
