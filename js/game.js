// Everything you see and tap. The rules live in engine.js, the pictures in levels.js.
(function () {
  const E = window.Engine, L = window.Levels, Sound = window.Sound, Scene = window.Scene, $ = id => document.getElementById(id);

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
    11: { name: 'teal', rgb: [30, 152, 150], pat: (x, y) => (x + 2 * y) % 8 < 2 },
    12: { name: 'midnight blue', rgb: [40, 46, 92], pat: (x, y) => (x * 3 + y * 5) % 13 === 0, lift: 1.7 },
  };

  // Layout, in grains
  const WIDE = 108, PX = 14, PY = 3, TOP = 94, LOW = TOP + 2 * E.R, QUEUE = 121, ROW = 13, ROWS = 4;
  const TALL = QUEUE + ROW * ROWS + 1;
  const UNDO_MAX = 60, FINALE = 250; // the celebration's length, in 60ths of a second (tap to skip it)
  // Speed runs the whole game (belt and sand together) slower or faster, so a picture is just as winnable at any speed.
  const SPEEDS = [['Slow', 0.55], ['Normal', 1], ['Fast', 1.75], ['Turbo', 3]];
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); // for people who have asked their device for less movement
  const between = (a, b) => a + Math.random() * (b - a);

  const canvas = $('game'), ctx = canvas.getContext('2d');
  const sand = document.createElement('canvas'); 
  const sandCtx = sand.getContext('2d'), SIDE = E.RUN; // SIDE: the picture's width on screen, in belt units
  let image, poured;

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('sandsort.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('sandsort.' + k, JSON.stringify(v)); } catch { /* private browsing */ } },
  };
  let done = store.get('done', []), patterns = store.get('patterns', true), speed = store.get('speed', 1), sound = store.get('sound', false);
  if (!SPEEDS[speed]) speed = 1;
  let index = 0, level, game, history = [], flying = {}, slide = [], grains = [], pops = [], fills = {}, ended = false;
  let night = store.get('night', false), lite = false, slow = 0, heat = [], bounce = [], rings = [], rockets = [];
  let timed = store.get('timed', false), stars = store.get('stars', []), timing = null; // timing: { limit, left } in 60ths of a second, or null
  let sparks = [], floats = [], intro = 1, finale = 0, clock = 0, run = 0, lastFill = -999, shake = [];

  const tint = (rgb, k) => rgb.map(v => Math.max(0, Math.min(255, Math.round(v * k))));
  const css = rgb => `rgb(${rgb.join(',')})`;
  // Colours worked out once: SHADES[colour][pattern on/off][how light, 0 to 7]
  let SHADES;
  function makeShades() {
    SHADES = {};
    for (const [c, { rgb, lift }] of Object.entries(COLOURS)) SHADES[c] = [1, lift || 0.78].map(p => [0, 1, 2, 3, 4, 5, 6, 7].map(l => tint(rgb, p * (0.83 + l * 0.055))));
  }
  const shade = (colour, x, y, grain) => SHADES[colour][patterns && COLOURS[colour].pat(x, y) ? 1 : 0][(grain >> 4) & 7];
  function paintSand(target, img, grid, lit) {
    const W = img.width, d = img.data;
    for (let i = 0; i < grid.length; i++) {
      const g = grid[i], o = i * 4;
      if (!g) { d[o + 3] = 0; continue; }
      const c = shade(E.colourOf(g), i % W, Math.floor(i / W), g);
      const k = lit && i >= W && !grid[i - W] ? 1.22 : 1; // the top of a heap catches the light
      d[o] = c[0] * k; d[o + 1] = c[1] * k; d[o + 2] = c[2] * k; d[o + 3] = 255;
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
    sand.width = sand.height = game.size; image = sandCtx.createImageData(game.size, game.size); poured = new Uint8Array(game.grid.length);
    store.set('game', null);
    history = []; reset(); store.set('last', i);
    newClock();
    makeTaps(); refresh(); fit(); intro = calm.matches ? 1 : 0; explain();
  }
  // Pictures open one at a time. Any already cleared, and the one being played, stay open.
  const next = () => L.path.find(i => !done.includes(i)); // the first one not cleared yet, or undefined
  const open = i => done.includes(i) || i === next() || i === index;

  // The optional clock counts the game's own steps, so belt speed makes no difference. It waits for the first bucket,
  // stops whenever a message is open, and Undo doesn't turn it back.
  function newClock() { const n = L.limit(index) * 60; timing = timed ? { limit: n, left: n } : null; showTitle(); }
  const minutes = t => { const s = Math.ceil(t / 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function showTitle() {
    const small = document.createElement('small'), at = L.path.indexOf(index) + 1;
    small.textContent = timing ? `${at} of ${L.path.length} · ` : `Picture ${at} of ${L.path.length}`;
    if (timing) { const t = document.createElement('b'); t.id = 'clock'; t.textContent = minutes(timing.left); small.append(t); }
    $('title').replaceChildren(level.name, small); $('title').classList.toggle('timed', !!timing); $('title').classList.toggle('late', !!timing && timing.left <= 1800);
  }
  function countDown() {
    if (!timing || !history.length && timing.left === timing.limit || game.status !== 'playing') return;
    timing.left--;
    if (timing.left % 60 === 0) { $('clock').textContent = minutes(timing.left); $('title').classList.toggle('late', timing.left <= 1800); }
    if (timing.left === 1800) say('Thirty seconds left.');
    if (timing.left > 0) return;
    timing = null; showTitle();
    ask('Time’s up', 'No harm done. You can carry on without the clock, or start again for another try at the gold star.', 'Carry on', () => {}, 'Start again', () => start(index));
  }
  function ask(title, words, main, onMain, other, onOther, won = false) {
    $('end').classList.toggle('won', won);
    $('endTitle').textContent = title; $('endText').textContent = words;
    $('endMain').textContent = main; $('endOther').textContent = other;
    $('endMain').onclick = () => { $('end').close(); onMain(); };
    $('endOther').onclick = () => { $('end').close(); onOther(); };
    $('end').showModal();
  }
  function reset() { flying = {}; slide = game.columns.map(() => 0); grains = []; pops = []; heat = []; bounce = []; rings = []; rockets = []; sparks = []; floats = []; shake = []; ended = false; intro = 1; finale = 0; run = 0; lastFill = -999; Sound.sand(0); }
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
  // Where the fairy lights hang: just outside the belt, evenly spaced.
  const BULBS = ['#ffd36b', '#ff9d6b', '#ff86b0', '#8fd8ff', '#b7f08a'];
  const LIGHTS = Array.from({ length: 50 }, (_, i) => {
    const r = E.R + 5, bend = Math.PI * r, all = 2 * E.RUN + 2 * bend, mid = TOP + E.R; let p = i / 50 * all;
    if (p < E.RUN) return [PX + p, mid - r]; p -= E.RUN;
    if (p < bend) return [PX + E.RUN + Math.sin(p / r) * r, mid - Math.cos(p / r) * r]; p -= bend;
    if (p < E.RUN) return [PX + E.RUN - p, mid + r]; p -= E.RUN;
    return [PX - Math.sin(p / r) * r, mid + Math.cos(p / r) * r];
  });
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
  let gloss, glass, frameFill, beltFill, shadeTop, shadeLeft;
  function makeGradients() {
    const g = (x0, y0, x1, y1, stops) => { const q = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([a, c]) => q.addColorStop(a, c)); return q; };
    gloss = g(-5.2, 0, 5.2, 0, [[0, 'rgba(0,0,0,.28)'], [0.22, 'rgba(255,255,255,.32)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.34)']]);
    glass = g(PX, PY, PX + SIDE, PY + SIDE, [[0, 'rgba(255,255,255,.17)'], [0.28, 'rgba(255,255,255,.05)'], [0.285, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.08)']]);
    frameFill = g(PX, PY, PX + SIDE, PY + SIDE, [[0, '#ffe3a1'], [0.3, '#c98f35'], [0.55, '#f6cf7c'], [1, '#8f5f22']]);
    shadeTop = g(0, PY, 0, PY + 5, [[0, 'rgba(0,0,0,.42)'], [1, 'rgba(0,0,0,0)']]);
    shadeLeft = g(PX, 0, PX + 4, 0, [[0, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']]);
    beltFill = g(0, TOP - 3, 0, LOW + 3, [[0, '#7390a5'], [0.2, '#4b687d'], [0.8, '#3d586c'], [1, '#5f7d92']]);
  }
  function star(x, y, r, colour, alpha) {
    ctx.globalAlpha = alpha; ctx.fillStyle = colour; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.28 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.fill(); ctx.globalAlpha = 1;
  }
  // Sand pouring in from above to build a picture; t runs from 0 to 1.
  function pour(grid, t) {
    const W = game.size;
    poured.fill(0);
    for (let y = W - 1; y >= 0; y--) for (let x = 0; x < W; x++) {
      const g = grid[y * W + x]; if (!g) continue;
      const wait = (1 - y / W) * 0.62 + ((x * 37 + y * 17) % 23) / 23 * 0.13;
      const k = Math.max(0, Math.min(1, (t - wait) / 0.25)), ny = Math.round(y - (1 - k * k) * W);
      if (ny >= 0) poured[ny * W + x] = g;
    }
    return poured;
  }
  function drawIce(b) {
    const k = game.fine, x = PX + b.x0 / k, y = PY + b.y0 / k, w = (b.x1 - b.x0 + 1) / k, h = (b.y1 - b.y0 + 1) / k;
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
    ctx.fillStyle = frameFill; ctx.beginPath(); ctx.roundRect(PX - 2.6, PY - 2.6, SIDE + 5.2, SIDE + 5.2, 2.6); ctx.fill();
    ctx.fillStyle = '#121f2a'; ctx.beginPath(); ctx.roundRect(PX - 0.8, PY - 0.8, SIDE + 1.6, SIDE + 1.6, 0.8); ctx.fill();
    paintSand(sandCtx, image, finale ? pour(level.grid, Math.min(1, finale / 110)) : intro < 1 ? pour(game.grid, intro) : game.grid, true);
    ctx.drawImage(sand, PX, PY, SIDE, SIDE);
    if (!calm.matches) for (let i = 0; i < 14; i++) { // glints on the sand
      const W = game.size, age = (clock / 70 + i / 14 * 5) % 5, turn = Math.floor(clock / 350 + i / 14), q = (i * 1597 + turn * 2713 + i * turn * 331) * Math.round(game.fine * 2) % (W * W);
      if (age < 1 && image.data[q * 4 + 3]) star(PX + (q % W + 0.5) / game.fine, PY + (Math.floor(q / W) + 0.5) / game.fine, 2.6 * Math.sin(age * Math.PI), '#fffbe8', 0.9 * Math.sin(age * Math.PI));
    }
    ctx.fillStyle = shadeTop; ctx.fillRect(PX, PY, SIDE, 5); ctx.fillStyle = shadeLeft; ctx.fillRect(PX, PY, 4, SIDE); // the frame's shadow
    if (finale > 105 && finale < 165) { // a gleam sweeps across the finished picture
      const x = PX - 40 + (finale - 105) / 60 * 160, g = ctx.createLinearGradient(x - 14, 0, x + 14, 8);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,250,225,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(PX, PY, SIDE, SIDE);
    }
    if (intro >= 1 && !finale) for (const b of game.ice) if (!b.open) drawIce(b);
    ctx.fillStyle = glass; ctx.fillRect(PX, PY, SIDE, SIDE);

    beltPath(); ctx.lineWidth = 7.6; ctx.strokeStyle = '#0f1a23'; ctx.stroke();
    beltPath(); ctx.lineWidth = 5.8; ctx.strokeStyle = beltFill; ctx.stroke();
    beltPath(); ctx.lineWidth = 5.8; ctx.strokeStyle = 'rgba(12,22,30,.3)'; ctx.setLineDash([0.8, E.LOOP / 60 - 0.8]); ctx.lineDashOffset = -game.turn; ctx.stroke(); ctx.setLineDash([]);
    for (const x of [PX, PX + E.RUN]) { // turning wheels
      ctx.save(); ctx.translate(x, TOP + E.R); ctx.rotate(game.turn / E.R * 1.0);
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fillStyle = '#c98f35'; ctx.fill(); ctx.lineWidth = 0.6; ctx.strokeStyle = '#ffe3a1'; ctx.stroke();
      for (let i = 0; i < 5; i++) { ctx.rotate(Math.PI * 2 / 5); ctx.beginPath(); ctx.arc(0, 2.3, 0.85, 0, 7); ctx.fillStyle = '#5b3b12'; ctx.fill(); }
      ctx.restore();
    }

    ctx.globalCompositeOperation = 'lighter';
    LIGHTS.forEach(([x, y], i) => { // fairy lights round the belt
      const on = calm.matches ? 0.6 : 0.35 + 0.65 * Math.max(0, Math.sin(clock / (night ? 60 : 26) - i * 0.85)), c = BULBS[i % BULBS.length], q = finale ? 1 : on;
      if (!lite) { ctx.globalAlpha = q * (night ? 0.35 : 0.6); ctx.drawImage(Scene.glow(c), x - 2.6, y - 2.6, 5.2, 5.2); }
      ctx.globalAlpha = 0.35 + 0.65 * q; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 0.62, 0, 7); ctx.fill();
    });
    game.slots.forEach((b, i) => { // light pouring down with the sand
      if (!(heat[i] > 0.02) || !b) return;
      const [x, y] = beltPoint(E.slotPos(game, i)), base = COLOURS[b.colour].rgb, rgb = base.map(v => Math.min(255, v + 40)).join(','), g = ctx.createLinearGradient(0, PY + SIDE - 9, 0, y);
      g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.45, `rgba(${rgb},${0.55 * heat[i]})`); g.addColorStop(1, `rgba(${rgb},${0.15 * heat[i]})`);
      ctx.globalAlpha = (night ? 0.45 : 0.9) * (1.25 - (base[0] + base[1] + base[2]) / 765); ctx.fillStyle = g; // gentler for pale colours ctx.beginPath(); ctx.moveTo(x - 6.5, PY + SIDE - 9); ctx.lineTo(x + 6.5, PY + SIDE - 9); ctx.lineTo(x + 5, y); ctx.lineTo(x - 5, y); ctx.fill();
      ctx.drawImage(Scene.glow(css(COLOURS[b.colour].rgb)), x - 11, y - 11, 22, 22);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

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
      bucket(b, x, y, { scale: 1 + Math.sin((bounce[i] || 0) * 9) * (bounce[i] || 0) * 0.16 });
    });
    for (const p of pops) bucket(p.b, p.x, p.y - (1 - p.t) * 5, { scale: 0.2 + p.t * 1.05 });
    ctx.globalCompositeOperation = 'lighter';
    for (const q of rings) { ctx.globalAlpha = q.life * (night ? 0.4 : 0.8); ctx.strokeStyle = q.c; ctx.lineWidth = 0.4 + q.life * 1.6; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.stroke(); }
    for (const q of rockets) { ctx.globalAlpha = 0.9; ctx.drawImage(Scene.glow(q.c), q.x - 3.5, q.y - 3.5, 7, 7); }
    if (!lite) for (const p of sparks) if (p.star) { ctx.globalAlpha = Math.min(1, p.life / 25) * 0.55; ctx.drawImage(Scene.glow(p.c), p.x - p.size * 3, p.y - p.size * 3, p.size * 6, p.size * 6); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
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
    if (night) { n = Math.ceil(n * 0.5); power *= 0.7; }
    for (let i = 0; i < n && sparks.length < (lite ? 250 : 600); i++) {
      const a = Math.random() * 7, v = power * between(0.3, 1);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35, life: between(30, 65), size: between(0.8, 1.8), star: i % 5 === 0, c: colours[i % colours.length] });
    }
  }
  function tick() { // one step of the game itself; how many of these happen a second depends on the speed button
    const shut = game.columns.map(q => q.length && E.locked(game, q[0]));
    E.step(game); countDown();
    game.slots.forEach((b, i) => { if (b && b.hop === 1) bounce[i] = 1; });
    for (const t of game.taken) heat[t.slot] = 1;
    for (const t of game.taken) if (game.fine === 1 || (t.x + game.tick) % 2) grains.push({ x: PX + t.x / game.fine, y: PY + SIDE, v: between(0.2, 0.6), to: beltPoint(E.slotPos(game, t.slot))[0], c: css(SHADES[E.colourOf(t.grain)][0][(t.grain >> 4) & 7]) });
    for (const f of game.filled) {
      const [x, y] = beltPoint(E.slotPos(game, f.slot)), rgb = COLOURS[f.bucket.colour].rgb;
      pops.push({ b: f.bucket, x, y, t: 1 }); burst(x, y, [css(rgb), css(tint(rgb, 1.25)), '#fff3c9'], 30, 0.95);
      if (!calm.matches) rings.push({ x, y, r: 3, life: 1, c: css(tint(rgb, 1.3)) });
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
      for (let i = 0; i < 3; i++) burst(PX + between(b.x0, b.x1) / game.fine, PY + between(b.y0, b.y1) / game.fine, ['#e6f8ff', '#a9def2', '#ffffff'], 16, 0.8);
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
    heat = heat.map(v => v * 0.88); bounce = bounce.map(v => Math.max(0, v - 0.045));
    for (const q of rings) { q.r += 0.75; q.life -= 0.035; } rings = rings.filter(q => q.life > 0);
    for (const q of rockets) {
      q.y -= q.v; q.v *= 0.985; if (clock % 2) sparks.push({ x: q.x, y: q.y + 2, vx: between(-0.08, 0.08), vy: 0.15, life: 24, size: 0.8, c: '#ffd98a' });
      if (q.y <= q.top) { q.gone = true; burst(q.x, q.y, [q.c, q.c, '#fff3c9'], 64, 1.35); rings.push({ x: q.x, y: q.y, r: 2, life: 1, c: q.c }); }
    }
    rockets = rockets.filter(q => !q.gone);
    if (full) full--;
    if (game.status === 'playing' || ended || pops.length) return;
    if (game.status === 'won') { // the picture pours back in, with fireworks
      if (!finale) { reward(); Sound.win(); if (calm.matches) finale = FINALE; }
      if (finale < FINALE) {
        finale++;
        if (finale > 50 && finale < FINALE - 50 && finale % (night ? 30 : 14) === 0) rockets.push({ x: between(PX + 6, PX + SIDE - 6), y: TOP + 10, v: between(1.5, 1.9), top: between(PY + 8, PY + 48), c: css(tint(COLOURS[Math.floor(between(1, 12))].rgb, 1.25)) });
        return;
      }
    } else Sound.stuck();
    finish();
  }
  let opened, starred; // what the last win brought
  function reward() { // saved straight away, in case the game is closed during the fireworks
    store.set('game', null); const was = next(); opened = undefined;
    if (!done.includes(index)) { done.push(index); store.set('done', done); }
    if (next() !== was) opened = next();
    starred = !!timing;
    if (starred && !stars.includes(index)) { stars.push(index); store.set('stars', stars); }
  }
  function finish() {
    ended = true;
    if (game.status !== 'won') return ask('The belt is stuck', 'None of the buckets on the belt can reach their colour, and you can\'t send another. Undo takes back your last bucket; press it again to go back further.', 'Undo', undo, 'Restart', () => start(index));
    const to = next(), words = [`You cleared every grain of ${level.name}.`];
    if (starred) words.push(`You beat the clock with ${minutes(timing ? timing.left : 0)} to spare and earned a gold star!`);
    if (opened !== undefined) words.push(`${L.defs[opened].name} is now unlocked.`);
    if (to === undefined) words.push('You have cleared every picture. You can play any of them again.');
    ask('Picture cleared!', words.join(' '), to === undefined ? 'Choose a picture' : 'Next picture', () => (to === undefined ? showLevels() : start(to)), 'Play again', () => start(index), true);
  }
  let thumbs = [], thumbTimer;
  const PARTS = ['Gentle', 'Steady', 'Tricky', 'Expert'];
  function showLevels() {
    const cards = [], each = L.path.length / PARTS.length;
    L.path.forEach((i, at) => {
      if (at % each === 0) { const h = document.createElement('h3'); h.textContent = PARTS[at / each]; cards.push(h); }
      const d = L.defs[i], b = document.createElement('button'), n = document.createElement('span'), shut = !open(i), state = [];
      b.type = 'button';
      if (!thumbs[i]) { thumbs[i] = document.createElement('canvas'); thumbs[i].width = thumbs[i].height = 80; }
      n.textContent = `${at + 1}. ${d.name}${done.includes(i) ? ' ✓' : ''}`;
      if (stars.includes(i)) { const s = document.createElement('i'); s.className = 'star'; s.textContent = ' ★'; n.append(s); }
      if (d.fine) { const s = document.createElement('small'); s.textContent = 'Masterpiece'; n.append(s); }
      if (done.includes(i)) state.push('cleared'); if (stars.includes(i)) state.push('gold star'); if (shut) state.push('locked');
      b.setAttribute('aria-label', [`${at + 1}. ${d.name}`, ...(d.fine ? ['masterpiece'] : []), ...state].join(', '));
      if (i === index) b.setAttribute('aria-current', 'true');
      b.classList.toggle('shut', shut); b.disabled = shut;
      b.append(thumbs[i], n); b.onclick = () => { $('levels').close(); start(i); };
      cards.push(b);
    });
    $('cards').replaceChildren(...cards);
    $('count').textContent = next() === undefined ? 'Every picture is open.' : `${done.length} of ${L.path.length} cleared. Finish ${L.defs[next()].name} to open the next one.`;
    $('night').checked = night; $('timed').checked = timed; $('patterns').checked = patterns; $('levels').showModal();
    drawThumbs();
  }
  function drawThumbs() { // one at a time, so the list opens straight away; each is drawn once, then kept
    const i = $('levels').open ? L.path.find(i => !thumbs[i].drawn) : undefined;
    if (i === undefined) return;
    const g = L.build(L.defs[i]).grid, c = thumbs[i]; c.width = c.height = Math.sqrt(g.length); c.drawn = true;
    paintSand(c.getContext('2d'), new ImageData(c.width, c.width), g);
    clearTimeout(thumbTimer); thumbTimer = setTimeout(drawThumbs, 4);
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

  let scale = 1, picture = { x: 0, y: 0, w: 1 };
  function fit() {
    const box = $('main').getBoundingClientRect(), k = Math.min(box.width / WIDE, box.height / TALL), dpr = Math.min(3, devicePixelRatio || 1);
    canvas.style.width = k * WIDE + 'px'; canvas.style.height = k * TALL + 'px';
    Scene.set(L.defs[index], index); document.querySelector('meta[name=theme-color]').content = document.body.style.background = L.defs[index].sky[0];
    canvas.width = Math.round(k * WIDE * dpr); canvas.height = Math.round(k * TALL * dpr); scale = k * dpr;
    makeGradients();
    const c = canvas.getBoundingClientRect(); picture = { x: c.left + PX * k, y: c.top + PY * k, w: SIDE * k };
    draw();
  }
  // Remember a half-finished picture, so closing the game (or nodding off) doesn't lose it.
  const stamp = () => { const d = L.defs[index]; return [d.name, d.slots, d.columns, d.mix, d.seed, (d.order || '').length].join(); };
  function keep() {
    if (game.status !== 'playing' || !history.length) return;
    let text = ''; for (const g of game.grid) text += String.fromCharCode(g);
    const { grid, taken, filled, thawed, ...rest } = game;
    store.set('game', { stamp: stamp(), index, grid: btoa(text), rest, timing });
  }
  function resume() {
    const g = store.get('game', null);
    if (!g || !L.defs[g.index]) return false;
    start(g.index); if (g.stamp !== stamp()) return false;
    game = { ...game, ...g.rest, grid: Uint8Array.from(atob(g.grid), c => c.charCodeAt(0)), settled: false }; store.set('game', g);
    timing = timed && g.timing || null; showTitle();
    refresh(); say('Carrying on where you left off.'); floats.push({ words: 'Welcome back', t: 1.6 });
    return true;
  }
  let before = 0, owed = 0, owedFx = 0, frames = 0;
  function frame(now) {
    const gap = now - before, real = Math.min(gap * 60 / 1000, 4), paused = document.querySelector('dialog[open]'); before = now;
    // If this device can't keep up, quietly drop the fanciest effects.
    // (Low Power Mode on an iPhone gives 30 frames a second, a gap of 33. That's fine and doesn't count.)
    if (gap < 200) { slow = Math.max(0, slow + (gap > 45 ? 1 : -1)); if (slow > 120) lite = true; }
    let took = 0;
    if (!paused) {
      if (intro >= 1) owed += real * SPEEDS[speed][1];
      for (; owed >= 1; owed--) { tick(); took += game.taken.length; }
      for (owedFx += real; owedFx >= 1; owedFx--) effects();
    }
    Sound.sand(took);
    draw(); if (++frames % 2) Scene.draw(calm.matches ? 0 : clock, sand, picture, (night ? 0.55 : 1) * (finale ? 1.25 : 1), calm.matches, lite);
    requestAnimationFrame(frame);
  }

  $('undo').onclick = undo;
  $('restart').onclick = () => start(index);
  $('menu').onclick = showLevels;
  $('closeTip').onclick = () => $('tip').close();
  $('closeLevels').onclick = () => $('levels').close();
  $('levels').addEventListener('close', () => { if (game.status !== 'playing') ended = false; });
  $('end').addEventListener('cancel', e => e.preventDefault());
  $('patterns').onchange = e => { patterns = e.target.checked; store.set('patterns', patterns); thumbs = []; makeFills(); showCards(); };
  const showCards = () => { $('levels').close(); showLevels(); };
  addEventListener('keydown', e => { if (!document.querySelector('dialog[open]') && /^[1-9]$/.test(e.key) && game.columns[e.key - 1]) tap(e.key - 1); });
  addEventListener('resize', fit);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); Sound.rest(); } else Sound.wake(); });
  addEventListener('pagehide', keep); setInterval(keep, 15000);
  $('stage').addEventListener('pointerdown', () => { if (finale > 20) finale = FINALE; });
  function showNight() { document.body.classList.toggle('night', night); Sound.soft(night); }
  $('night').onchange = e => { night = e.target.checked; store.set('night', night); showNight(); };

  $('timed').onchange = e => { // turning it off stops the clock at once; turning it on starts with a fresh picture
    timed = e.target.checked; store.set('timed', timed);
    if (!timed) { timing = null; showTitle(); } else if (!history.length && game.left === level.grid.length) newClock();
  };

  const speedButtons = [...$('speeds').children];
  function showSpeed() { speedButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === speed)); }
  speedButtons.forEach((b, i) => { b.onclick = () => { speed = i; store.set('speed', i); showSpeed(); }; });
  function showSound() { $('sound').textContent = sound ? 'Sound: on' : 'Sound: off'; $('sound').setAttribute('aria-pressed', sound); }
  $('sound').onclick = () => { sound = !sound; store.set('sound', sound); Sound.set(sound); showSound(); if (sound) Sound.fill(1); };
  showSpeed(); showSound(); if (sound) Sound.set(true);

  makeFills(); showNight();
  if (!resume()) {
    const last = store.get('last', 0); index = -1;
    start(open(last) ? last : next() ?? L.path[0]);
  }
  window.sandSort = { get game() { return game; }, tap, start, get speed() { return speed; }, get lite() { return lite; }, keep }; // for testing
  requestAnimationFrame(t => { before = t; frame(t); });
})();
