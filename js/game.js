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
  const UNDO_MAX = 60, FINALE = 300; // the celebration's length, in 60ths of a second (tap to skip it)
  // Speed runs the whole game (belt and sand together) slower or faster, so a picture is just as winnable at any speed.
  const SPEEDS = [['Slow', 0.55], ['Normal', 1], ['Fast', 1.75], ['Turbo', 3]];
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); // for people who have asked their device for less movement
  const between = (a, b) => a + Math.random() * (b - a);

  const canvas = $('game'), ctx = canvas.getContext('2d');
  const sand = document.createElement('canvas'); 
  const sandCtx = sand.getContext('2d'), SIDE = E.RUN; // SIDE: the picture's width on screen, in belt units
  let image, poured, speckle;

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('sandsort.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('sandsort.' + k, JSON.stringify(v)); } catch { /* private browsing */ } },
  };
  let done = store.get('done', []), patterns = store.get('patterns', true), speed = store.get('speed', 1), sound = store.get('sound', false);
  if (!SPEEDS[speed]) speed = 1;
  let index = 0, level, game, history = [], flying = {}, slide = [], grains = [], pops = [], fills = {}, ended = false;
  let night = store.get('night', false), lite = false, slow = 0, heat = [], bounce = [], rings = [], rockets = [];
  let timed = store.get('timed', false), stars = store.get('stars', []), timing = null; // timing: { limit, left } in 60ths of a second, or null
  let falls = [], arrive = 1, glee = 0, ghost = 0; // opened padlocks, buckets arriving, the gold line's pulse, Undo's fade
  const ghostly = document.createElement('canvas'), POP = 0.026; // POP: how quickly a full bucket flies off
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
  // The main picture is drawn with four dots to a grain. Corners where two colours meet are rounded off, so curves look
  // smooth, and every dot is a touch lighter or darker, like real sand. Everything slow is worked out beforehand.
  let INKS, masks = {};
  function makeInks() {
    INKS = new Uint32Array(16 * 128); masks = {};
    const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
    for (const c of Object.keys(COLOURS)) for (let p = 0; p < 2; p++) for (let l = 0; l < 8; l++) for (let lit = 0; lit < 2; lit++) for (let n = 0; n < 4; n++) {
      const [r, g, b] = SHADES[c][p][l].map(v => Math.min(255, Math.round(v * (lit ? 1.22 : 1) * (0.955 + n * 0.03))));
      INKS[c << 7 | p << 6 | l << 3 | lit << 2 | n] = (little ? 255 << 24 | b << 16 | g << 8 | r : r << 24 | g << 16 | b << 8 | 255) >>> 0;
    }
  }
  function maskFor(W) { // which grains take the pattern's darker shade, for every colour
    if (masks[W]) return masks[W];
    const m = new Uint8Array(16 * W * W);
    if (patterns) for (const c of Object.keys(COLOURS)) for (let i = 0; i < W * W; i++) m[c * W * W + i] = COLOURS[c].pat(i % W, Math.floor(i / W)) ? 64 : 0;
    return (masks[W] = m);
  }
  function paintFine(grid) {
    const W = game.size, WW = W * 2, all = W * W, out = new Uint32Array(image.data.buffer), mask = maskFor(W);
    for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
      const g = grid[i], c = g & 15, o = y * 2 * WW + x * 2;
      const gu = y ? grid[i - W] : g, gd = y < W - 1 ? grid[i + W] : g, gl = x ? grid[i - 1] : g, gr = x < W - 1 ? grid[i + 1] : g;
      const u = gu & 15, d = gd & 15, l = gl & 15, r = gr & 15;
      const ink = (q, n) => { const k = q & 15; return k ? INKS[k << 7 | mask[k * all + i] | (q >> 4 & 7) << 3 | (u ? 0 : 4) | n] : 0; };
      if (!c && !u && !d && !l && !r) { out[o] = out[o + 1] = out[o + WW] = out[o + WW + 1] = 0; continue; }
      const round = u !== d && l !== r;
      out[o] = ink(round && l === u ? gu : g, speckle[o]);
      out[o + 1] = ink(round && u === r ? gu : g, speckle[o + 1]);
      out[o + WW] = ink(round && l === d ? gd : g, speckle[o + WW]);
      out[o + WW + 1] = ink(round && d === r ? gd : g, speckle[o + WW + 1]);
    }
    sandCtx.putImageData(image, 0, 0);
  }
  function makeFills() {
    makeShades(); makeInks();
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
    sand.width = sand.height = game.size * 2; image = sandCtx.createImageData(sand.width, sand.width);
    speckle = Uint8Array.from({ length: sand.width ** 2 }, (_, k) => Math.imul(k + 1, 0x9E3779B1) >>> 30); poured = new Uint8Array(game.grid.length);
    store.set('game', null);
    history = []; reset(); store.set('last', i);
    newClock(); total = level.grid.length; shownDone = 0; ahead = 0;
    makeTaps(); refresh(); fit(); intro = arrive = calm.matches ? 1 : 0; explain();
  }
  // Pictures open one at a time. Any already cleared, and the one being played, stay open.
  // There are two trails, each opening one at a time by itself, so the newer pictures can be played before the first 48 are finished.
  const nextIn = trail => trail.find(i => !done.includes(i)); // the first one not cleared yet, or undefined
  const next = () => nextIn(L.trails.find(t => t.includes(index)) || L.trails[0]);
  const open = i => done.includes(i) || i === index || L.trails.some(t => nextIn(t) === i);
  const anyNext = () => next() ?? L.trails.map(nextIn).find(i => i !== undefined);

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
  function reset() { flying = {}; slide = game.columns.map(() => 0); grains = []; pops = []; heat = []; bounce = []; rings = []; rockets = []; falls = []; arrive = 1; glee = 0; ghost = 0; sparks = []; floats = []; shake = []; ended = false; intro = 1; finale = 0; run = 0; lastFill = -999; Sound.sand(0); }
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
    if (!calm.matches) { ghostly.width = canvas.width; ghostly.height = canvas.height; ghostly.getContext('2d').drawImage(canvas, 0, 0); }
    game = history.pop(); reset(); refresh(); if (!calm.matches) ghost = 1;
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
  function bucket(b, x, y, { front = true, secret = false, scale = 1, lock = 0, handle = false, tilt = 0, squash = 0, wobble = 0, now = 0 } = {}) {
    ctx.save(); ctx.translate(x, y + 5); ctx.rotate(tilt); ctx.scale(scale * (1 + squash), scale * (1 - squash)); ctx.translate(0, -5); ctx.globalAlpha = front ? 1 : 0.85;
    ctx.fillStyle = 'rgba(8,14,20,.3)'; ctx.beginPath(); ctx.ellipse(0.5, 5.4, 4.4, 1.1, 0, 0, 7); ctx.fill();
    if (handle) { ctx.beginPath(); ctx.ellipse(0, -4.6, 4.7, 3.1, 0, Math.PI, 0); ctx.lineWidth = 0.6; ctx.strokeStyle = '#cfd8de'; ctx.stroke(); } // folded away on the belt
    pail(0, 0); ctx.fillStyle = secret ? '#8797a3' : fills[b.colour]; ctx.fill();
    if (!secret && b.need < b.size) {
      ctx.save(); pail(0, 0); ctx.clip();
      const top = 5 - 9.8 * (1 - b.need / b.size), w = wobble * 0.5; // the sand inside is a little heap that stirs as more pours in
      const edge = () => { ctx.moveTo(-6, top + 0.5); ctx.bezierCurveTo(-3, top - 0.6 + Math.sin(now / 5) * w, -1.5, top - 1.1, 0, top - 0.9 + Math.sin(now / 4 + 1) * w); ctx.bezierCurveTo(1.5, top - 1.1, 3, top - 0.6 + Math.sin(now / 5 + 2) * w, 6, top + 0.5); };
      ctx.fillStyle = 'rgba(16,26,35,.55)'; ctx.beginPath(); edge(); ctx.lineTo(6, -6); ctx.lineTo(-6, -6); ctx.fill();
      ctx.beginPath(); edge(); ctx.lineWidth = 0.45; ctx.strokeStyle = 'rgba(255,250,230,.55)'; ctx.stroke();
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
    if (!calm.matches) { // a slow gleam slides across
      const g = (clock % 260) / 130 * (w + h) - h; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.moveTo(x + g + h, y); ctx.lineTo(x + g + h + 3, y); ctx.lineTo(x + g + 3, y + h); ctx.lineTo(x + g, y + h); ctx.fill(); ctx.restore();
    }
    ctx.lineWidth = 1; ctx.strokeStyle = '#f2fcff'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.lineWidth = 0.4; ctx.strokeStyle = '#2d6c8f'; ctx.strokeRect(x, y, w, h);
    ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 3.9, 0, 7); ctx.fillStyle = '#17506f'; ctx.fill(); ctx.lineWidth = 0.6; ctx.strokeStyle = '#f2fcff'; ctx.stroke();
    text(b.melt - game.done, x + w / 2, y + h / 2 + 0.2, 4.6, '#fff');
  }

  // The game moves in steps, 60 a second at Normal speed. Drawing looks a fraction of a step ahead, so movement stays
  // smooth at every speed and on faster screens. `ahead` is for the game, `drift` for decorations.
  let ahead = 0, drift = 0, total = 1, shownDone = 0;
  const place = i => beltPoint(E.slotPos(game, i) + ahead * E.SPEED);
  const backOut = t => { const q = t - 1; return 1 + 2.2 * q * q * q + 1.2 * q * q; }; // goes a little too far, then settles
  const easeOut = t => 1 - (1 - t) ** 3;
  // The gold line that grows round the frame as the picture clears: two ends, from the top middle to the bottom middle.
  function framePoint(k, side) {
    const half = SIDE / 2 + 1.3, mid = PX + SIDE / 2, d = k * half * 4, top = PY - 1.3;
    if (d <= half) return [mid + side * d, top];
    if (d <= half * 3) return [mid + side * half, top + d - half];
    return [mid + side * (half * 4 - d), top + half * 2];
  }
  function drawProgress(now) {
    if (shownDone < 0.002) return;
    const k = Math.min(1, shownDone), dim = night ? 0.55 : 1;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [w, c] of [[1.5, '#7a4c12'], [0.9, '#fff3c4']]) for (const side of [-1, 1]) { // the dark edge first, then the gold
      const line = () => { ctx.beginPath(); ctx.moveTo(...framePoint(0, side)); for (const q of [0.25, 0.75]) if (k > q) ctx.lineTo(...framePoint(q, side)); ctx.lineTo(...framePoint(k, side)); ctx.stroke(); };
      ctx.globalAlpha = dim * 0.9; ctx.lineWidth = w; ctx.strokeStyle = c; line(); if (w > 1) continue;
      const [x, y] = framePoint(k, side), r = 4.2 + (calm.matches ? 0 : Math.sin(now / 24) * 0.7) + glee * 4;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = dim * 0.9; ctx.drawImage(Scene.glow('#ffd98a'), x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }

  function draw() {
    const now = clock + drift;
    ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, WIDE, TALL);
    ctx.fillStyle = frameFill; ctx.beginPath(); ctx.roundRect(PX - 2.6, PY - 2.6, SIDE + 5.2, SIDE + 5.2, 2.6); ctx.fill();
    drawProgress(now);
    ctx.fillStyle = '#121f2a'; ctx.beginPath(); ctx.roundRect(PX - 0.8, PY - 0.8, SIDE + 1.6, SIDE + 1.6, 0.8); ctx.fill();
    const shown = finale ? pour(level.grid, Math.min(1, finale / 110)) : intro < 1 ? pour(game.grid, intro) : game.grid;
    paintFine(shown);
    const wave = calm.matches || finale < 112 ? 0 : Math.sin(Math.min(1, (finale - 112) / (FINALE - 112)) * Math.PI); // the finished picture ripples like silk
    if (wave > 0.01) {
      ctx.save(); ctx.beginPath(); ctx.rect(PX, PY, SIDE, SIDE); ctx.clip();
      const strips = 80, w = SIDE / strips, sw = sand.width / strips;
      for (let i = 0; i < strips; i++) {
        const a = i * 0.13 - now * 0.075, up = Math.sin(a) * 1.5 * wave, glow = Math.cos(a) * 0.13 * wave;
        ctx.drawImage(sand, i * sw, 0, sw, sand.height, PX + i * w, PY - 1.6 * wave + up, w + 0.06, SIDE + 3.2 * wave);
        ctx.fillStyle = glow > 0 ? `rgba(255,250,225,${glow})` : `rgba(10,18,30,${-glow})`; ctx.fillRect(PX + i * w, PY, w + 0.06, SIDE);
      }
      ctx.restore();
    } else ctx.drawImage(sand, PX, PY, SIDE, SIDE);
    if (!calm.matches) for (let i = 0; i < 14; i++) { // glints on the sand
      const W = game.size, age = (now / 70 + i / 14 * 5) % 5, turn = Math.floor(clock / 350 + i / 14), q = (i * 1597 + turn * 2713 + i * turn * 331) * Math.round(game.fine * 2) % (W * W);
      if (age < 1 && shown[q]) star(PX + (q % W + 0.5) / game.fine, PY + (Math.floor(q / W) + 0.5) / game.fine, 2.6 * Math.sin(age * Math.PI), '#fffbe8', 0.9 * Math.sin(age * Math.PI));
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
    beltPath(); ctx.lineWidth = 5.8; ctx.strokeStyle = 'rgba(12,22,30,.3)'; ctx.setLineDash([0.8, E.LOOP / 60 - 0.8]); ctx.lineDashOffset = -(game.turn + ahead * E.SPEED); ctx.stroke(); ctx.setLineDash([]);
    for (const x of [PX, PX + E.RUN]) { // turning wheels
      ctx.save(); ctx.translate(x, TOP + E.R); ctx.rotate((game.turn + ahead * E.SPEED) / E.LOOP * Math.PI * 2 / 5 * 21); // a whole number of spokes each lap, so no jump
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fillStyle = '#c98f35'; ctx.fill(); ctx.lineWidth = 0.6; ctx.strokeStyle = '#ffe3a1'; ctx.stroke();
      for (let i = 0; i < 5; i++) { ctx.rotate(Math.PI * 2 / 5); ctx.beginPath(); ctx.arc(0, 2.3, 0.85, 0, 7); ctx.fillStyle = '#5b3b12'; ctx.fill(); }
      ctx.restore();
    }

    ctx.globalCompositeOperation = 'lighter';
    LIGHTS.forEach(([x, y], i) => { // fairy lights round the belt
      const on = calm.matches ? 0.6 : 0.35 + 0.65 * Math.max(0, Math.sin(now / (night ? 60 : 26) - i * 0.85)), c = BULBS[i % BULBS.length], q = finale ? 1 : on;
      if (!lite) { ctx.globalAlpha = q * (night ? 0.35 : 0.6); ctx.drawImage(Scene.glow(c), x - 2.6, y - 2.6, 5.2, 5.2); }
      ctx.globalAlpha = 0.35 + 0.65 * q; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 0.62, 0, 7); ctx.fill();
    });
    game.slots.forEach((b, i) => { // light pouring down with the sand
      if (!(heat[i] > 0.02) || !b) return;
      const [x, y] = place(i), base = COLOURS[b.colour].rgb, rgb = base.map(v => Math.min(255, v + 40)).join(','), g = ctx.createLinearGradient(0, PY + SIDE - 9, 0, y);
      g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.45, `rgba(${rgb},${0.55 * heat[i]})`); g.addColorStop(1, `rgba(${rgb},${0.15 * heat[i]})`);
      ctx.globalAlpha = (night ? 0.3 : 0.6) * (1.25 - (base[0] + base[1] + base[2]) / 765); ctx.fillStyle = g; // gentler for pale colours
      ctx.beginPath(); ctx.moveTo(x - 6.5, PY + SIDE - 9); ctx.lineTo(x + 6.5, PY + SIDE - 9); ctx.lineTo(x + 5, y); ctx.lineTo(x - 5, y); ctx.fill();
      ctx.drawImage(Scene.glow(css(COLOURS[b.colour].rgb)), x - 11, y - 11, 22, 22);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    const used = game.slots.filter(Boolean).length;
    game.slots.forEach((b, i) => { // empty spaces
      if (b) return;
      const [x, y] = place(i);
      ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fillStyle = 'rgba(12,22,30,.45)'; ctx.fill(); ctx.lineWidth = 0.7; ctx.strokeStyle = '#d5e2ea'; ctx.stroke();
    });
    text(full ? note : `${used} of ${game.slots.length} spaces used`, WIDE / 2, TOP + E.R, 4, used === game.slots.length ? '#ffd166' : '#d5e2ea');

    const ease = v => 1 - backOut(1 - Math.max(0, v - drift * 0.06)); // the queue moves up with a soft bounce
    const rise = c => ease(slide[c] || 0), lift = (c, r) => { // at the start the buckets arrive one after another
      const k = Math.max(0, Math.min(1, arrive * 2 - c * 0.12 - r * 0.2)); return k >= 1 ? 0 : (1 - backOut(k)) * 46;
    };
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, WIDE, TALL); ctx.clip();
    game.columns.forEach((q, c) => { // waiting buckets
      const ready = q.length && !calm.matches && game.status === 'playing' && E.canRelease(game, c), more = q.length > ROWS;
      for (let r = Math.min(q.length, more ? ROWS - 1 : ROWS) - 1; r >= 0; r--)
        bucket(q[r], colX(c) + (r ? 0 : Math.sin((shake[c] || 0) * 18) * (shake[c] || 0) * 1.6), QUEUE + ROW / 2 + (r + rise(c)) * ROW + lift(c, r) + (r || !ready ? 0 : Math.sin(now / 34 + c * 1.1) * 0.35), { front: r === 0, secret: q[r].hidden && r > 0, scale: r ? 0.92 : 1.12, lock: E.locked(game, q[r]), handle: true });
      if (more) text(`+${q.length - ROWS + 1}`, colX(c), QUEUE + ROW * (ROWS - 0.5), 5, '#d5e2ea');
    });
    ctx.restore();
    game.columns.forEach((q, c) => q.slice(0, ROWS - 1).forEach((b, r) => { // ropes between tied buckets
      if (!b.rope || b.mate < c) return;
      const r2 = game.columns[b.mate].findIndex(m => m.rope === b.rope); if (r2 < 0) return;
      const at = (col, row) => [colX(col), QUEUE + ROW / 2 + (row + rise(col)) * ROW + lift(col, row) - 1.4], [x1, y1] = at(c, r), [x2, y2] = r2 < ROWS - 1 ? at(b.mate, r2) : [colX(b.mate) - 7, QUEUE + ROW * (ROWS - 0.6)];
      const line = () => { ctx.beginPath(); ctx.moveTo(x1 + 4.6, y1); ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + 3.4, x2 - 4.6, y2); ctx.stroke(); };
      ctx.lineCap = 'round'; ctx.lineWidth = 2.3; ctx.strokeStyle = '#4a2f12'; line(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#e6bd78'; line();
      ctx.setLineDash([0.5, 1.3]); ctx.strokeStyle = '#9a6a2c'; line(); ctx.setLineDash([]); ctx.lineCap = 'butt';
      for (const [x, y] of [[x1 + 4.4, y1], [x2 - 4.4, y2]]) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0, 7); ctx.fillStyle = '#e6bd78'; ctx.fill(); ctx.lineWidth = 0.5; ctx.strokeStyle = '#4a2f12'; ctx.stroke(); }
    }));

    for (const g of grains) { ctx.fillStyle = g.c; ctx.fillRect(g.x - 0.5, g.y + g.v * drift, 1, 1 + g.v * 0.9); } // falling grains stretch a little
    game.slots.forEach((b, i) => {
      if (!b) return;
      let [x, y] = place(i), tilt = 0, squash = 0;
      const f = flying[i], q = Math.max(0, (bounce[i] || 0) - drift * 0.03);
      if (f && b.hop) {
        const k = Math.min(1, 1 - (b.hop - ahead) / E.HOP), e = k * k * (3 - 2 * k);
        tilt = calm.matches ? 0 : Math.sin(k * Math.PI) * 0.3 * (x < f.x ? -1 : 1); squash = -Math.sin(k * Math.PI) * 0.1;
        x = f.x + (x - f.x) * e; y = f.y + (y - f.y) * e - Math.sin(k * Math.PI) * 8;
      } else if (!calm.matches) { squash = Math.sin(q * 11) * q * 0.2; tilt = Math.sin(now / 26 + i * 1.9) * (0.025 + (y > TOP + 0.5 ? 0.035 : 0)) + Math.sin(q * 9) * q * 0.14; }
      bucket(b, x, y, { tilt, squash, wobble: heat[i] || 0, now });
    });
    for (const p of pops) { // a full bucket swells and turns into a spark of light, which flies to the gold line
      const k = Math.min(1, 1 - p.t + drift * POP);
      if (k < 0.45) { const e = k / 0.45; bucket(p.b, p.x, p.y - e * 3, { scale: 1 + Math.sin(e * Math.PI) * 0.28 - e * e * 0.85, tilt: calm.matches ? 0 : e * e * 0.9 }); }
      if (k > 0.3 && !calm.matches) {
        const [x, y] = orb(p, k), r = 6.5 * Math.sin(Math.min(1, (k - 0.3) / 0.2) * Math.PI / 2);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = night ? 0.6 : 1; ctx.drawImage(Scene.glow(p.c), x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
        star(x, y, r * 0.45, '#fffbe8', 0.95);
      }
    }
    for (const q of falls) { // an opened padlock tumbles away
      ctx.save(); ctx.globalAlpha = Math.min(1, q.life / 16); ctx.translate(q.x + q.vx * drift, q.y + q.vy * drift); ctx.rotate(q.turn);
      ctx.beginPath(); ctx.arc(1.6, -2.4, 2, Math.PI * 0.9, Math.PI * 2.1); ctx.lineWidth = 1; ctx.strokeStyle = '#e8eef2'; ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-3.5, -1.7, 7, 5.6, 1.1); ctx.fillStyle = '#f2b632'; ctx.fill(); ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const q of rings) { ctx.globalAlpha = q.life * (night ? 0.4 : 0.8); ctx.strokeStyle = q.c; ctx.lineWidth = 0.4 + q.life * 1.6; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.stroke(); }
    for (const q of rockets) { ctx.globalAlpha = 0.9; ctx.drawImage(Scene.glow(q.c), q.x - 3.5, q.y - 3.5, 7, 7); }
    if (!lite) for (const p of sparks) if (p.star) { ctx.globalAlpha = Math.min(1, p.life / 25) * 0.55; ctx.drawImage(Scene.glow(p.c), p.x - p.size * 3, p.y - p.size * 3, p.size * 6, p.size * 6); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (const p of sparks) {
      const x = p.x + p.vx * drift, y = p.y + p.vy * drift;
      if (p.star) { star(x, y, p.size * 1.8, p.c, Math.min(1, p.life / 20)); continue; }
      ctx.globalAlpha = Math.min(1, p.life / 20); ctx.fillStyle = p.c;
      const a = p.life * (p.spin || 0), m = Math.cos(a) * p.size * 0.6, n = Math.sin(a) * p.size * 0.6, thin = p.shard ? 0.4 : 1; // little tumbling flakes
      ctx.beginPath(); ctx.moveTo(x + m, y + n); ctx.lineTo(x - n * thin, y + m * thin); ctx.lineTo(x - m, y - n); ctx.lineTo(x + n * thin, y - m * thin); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of floats) {
      ctx.globalAlpha = Math.min(1, f.t * 2.5); ctx.font = '800 9px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif';
      ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14222d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const big = calm.matches ? 1 : 0.5 + 0.5 * backOut(Math.min(1, f.age / 16));
      ctx.save(); ctx.translate(WIDE / 2, TOP - 22 - easeOut(Math.min(1, f.age / 62)) * 10); ctx.scale(big, big); if (!calm.matches) ctx.rotate(Math.sin(f.age / 9) * 0.05 * f.t);
      ctx.strokeText(f.words, 0, 0); ctx.fillStyle = '#ffd766'; ctx.fillText(f.words, 0, 0); ctx.restore(); ctx.globalAlpha = 1;
    }
    if (ghost > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = ghost; ctx.drawImage(ghostly, 0, 0); ctx.globalAlpha = 1; } // Undo melts from one moment to the other
  }

  // ---- running ----
  // Where a full bucket's spark has got to: a curve from the belt to the nearer end of the gold line.
  function orb(p, k) {
    const t = Math.max(0, (k - 0.35) / 0.65), e = t * t * (3 - 2 * t), [tx, ty] = framePoint(Math.min(1, 1 - game.left / total), p.side), u = 1 - e;
    return [u * u * p.x + 2 * u * e * (p.x + p.side * 14) + e * e * tx, u * u * (p.y - 3) + 2 * u * e * (p.y - 34) + e * e * ty];
  }
  // Fireworks come in shapes: a ball, a ring, a heart, a flower and a slow golden willow.
  function firework(x, y, c) {
    const kind = ['ball', 'ring', 'heart', 'flower', 'willow'][Math.floor(Math.random() * 5)];
    if (kind === 'ball') return burst(x, y, [c, c, '#fff3c9'], 64, 1.35);
    if (calm.matches) return;
    const n = night ? 24 : 48, power = night ? 0.75 : 1.05;
    for (let i = 0; i < n && sparks.length < (lite ? 250 : 700); i++) {
      const a = i / n * Math.PI * 2; let vx = Math.cos(a), vy = Math.sin(a), life = 55, size = 1.2, tint = i % 6 ? c : '#fff3c9';
      if (kind === 'heart') { vx = Math.sin(a) ** 3; vy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16; }
      if (kind === 'flower') { const r = 0.45 + 0.65 * Math.abs(Math.cos(a * 2.5)); vx *= r; vy *= r; }
      if (kind === 'willow') { const r = between(0.3, 1.1); vx *= r; vy = vy * r - 0.25; life = between(65, 95); size = 0.9; tint = i % 3 ? '#ffd98a' : '#fff3c9'; }
      sparks.push({ x, y, vx: vx * power, vy: vy * power, life, size, spin: 0.1, star: i % 6 === 0, c: tint });
    }
  }
  function burst(x, y, colours, n, power, shard = false) {
    if (calm.matches) return;
    if (night) { n = Math.ceil(n * 0.5); power *= 0.7; }
    for (let i = 0; i < n && sparks.length < (lite ? 250 : 600); i++) {
      const a = Math.random() * 7, v = power * between(0.3, 1);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35, life: between(30, 65), size: between(0.8, 1.8) * (shard ? 1.9 : 1), shard, spin: between(-0.16, 0.16), star: i % 5 === 0, c: colours[i % colours.length] });
    }
  }
  function tick() { // one step of the game itself; how many of these happen a second depends on the speed button
    const shut = game.columns.map(q => q.length && E.locked(game, q[0]));
    E.step(game); countDown();
    game.slots.forEach((b, i) => { if (!b || b.hop !== 1) return;
      bounce[i] = 1; const [x, y] = beltPoint(E.slotPos(game, i)); burst(x, y + 4, ['#d9c9a0', '#fff3c9'], 7, 0.35); // lands with a puff of dust
    });
    for (const t of game.taken) heat[t.slot] = 1;
    for (const t of game.taken) if (game.fine === 1 || (t.x + game.tick) % 2) grains.push({ x: PX + t.x / game.fine, y: PY + SIDE, v: between(0.2, 0.6), to: beltPoint(E.slotPos(game, t.slot))[0], c: css(SHADES[E.colourOf(t.grain)][0][(t.grain >> 4) & 7]) });
    for (const f of game.filled) {
      const [x, y] = beltPoint(E.slotPos(game, f.slot)), rgb = COLOURS[f.bucket.colour].rgb;
      pops.push({ b: f.bucket, x, y, t: 1, side: x < WIDE / 2 ? -1 : 1, c: css(tint(rgb, 1.25)) }); burst(x, y, [css(rgb), css(tint(rgb, 1.25)), '#fff3c9'], 30, 0.95);
      if (!calm.matches) rings.push({ x, y, r: 3, life: 1, c: css(tint(rgb, 1.3)) });
      run = game.tick - lastFill < 100 ? run + 1 : 0; lastFill = game.tick;
      if (run) floats.push({ words: ['', 'Double!', 'Triple!', 'Brilliant!'][Math.min(3, run)], t: 1, age: 0 });
      Sound.fill(run);
    }
    if (game.thawed.length) thaw();
    if (game.filled.length) {
      refresh();
      game.columns.forEach((q, c) => { if (shut[c] && !E.locked(game, q[0])) { burst(colX(c), QUEUE + ROW / 2, ['#f2b632', '#ffe3a1'], 18, 0.7); shake[c] = 0.6; if (!calm.matches) falls.push({ x: colX(c), y: QUEUE + ROW / 2, vx: between(-0.25, 0.25), vy: -0.7, turn: 0, life: 50 }); Sound.unlock(); say('A padlock has opened.'); } });
    }
  }
  function thaw() {
    for (const b of game.thawed) {
      for (let i = 0; i < 4; i++) burst(PX + between(b.x0, b.x1) / game.fine, PY + between(b.y0, b.y1) / game.fine, ['#e6f8ff', '#a9def2', '#ffffff'], 16, 0.8, true); // shards of ice
      if (!calm.matches) rings.push({ x: PX + (b.x0 + b.x1) / 2 / game.fine, y: PY + (b.y0 + b.y1) / 2 / game.fine, r: 3, life: 1, c: '#d9f5ff' });
      Sound.melt(); say('Some ice has melted.');
    }
  }
  function effects() { // 60 times a second whatever the speed
    clock++;
    if (intro < 1) intro = Math.min(1, intro + 1 / 75);
    if (arrive < 1) arrive = Math.min(1, arrive + 1 / 80);
    shownDone += ((finale ? 1 : 1 - game.left / total) - shownDone) * 0.07; glee *= 0.93; ghost = Math.max(0, ghost - 0.06);
    for (const g of grains) {
      g.y += g.v += 0.06; g.x += (g.to - g.x) * 0.06;
      if (g.y >= TOP - 3 && !lite && !calm.matches && Math.random() < 0.09 && sparks.length < 300) sparks.push({ x: g.x, y: TOP - 5, vx: between(-0.3, 0.3), vy: between(-0.45, -0.15), life: 18, size: 0.8, spin: 0.1, c: g.c }); // a tiny splash
    }
    grains = grains.filter(g => g.y < TOP - 3);
    if (!calm.matches && !lite) game.slots.forEach((b, i) => { // a trail of dust behind a jumping bucket
      const f = flying[i]; if (!b || !f || b.hop < 2 || clock % 2) return;
      const k = 1 - b.hop / E.HOP, e = k * k * (3 - 2 * k), [x, y] = beltPoint(E.slotPos(game, i));
      sparks.push({ x: f.x + (x - f.x) * e + between(-3, 3), y: f.y + (y - f.y) * e - Math.sin(k * Math.PI) * 8 + 4, vx: 0, vy: 0.1, life: 26, size: 1.1, spin: 0.08, c: css(tint(COLOURS[b.colour].rgb, 1.25)) });
    });
    for (const q of falls) { q.x += q.vx; q.y += q.vy += 0.06; q.turn += q.vx * 0.35; q.life--; } falls = falls.filter(q => q.life > 0);
    for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.vx *= 0.98; p.vy += 0.025; p.life--; }
    sparks = sparks.filter(p => p.life > 0);
    for (const f of floats) f.age = (f.age || 0) + 1;
    floats = floats.filter(f => (f.t -= 0.016) > 0).slice(-1);
    for (const p of pops) { // the spark leaves a glittering tail, and the gold line brightens when it arrives
      const k = 1 - p.t; if (!calm.matches && !lite && k > 0.4 && clock % 2) { const [x, y] = orb(p, k); sparks.push({ x, y, vx: between(-0.08, 0.08), vy: between(0, 0.12), life: 22, size: 0.8, spin: 0.1, c: clock % 4 > 1 ? p.c : '#fff3c9' }); }
      if ((p.t -= POP * (calm.matches ? 2.3 : 1)) <= 0) glee = Math.min(1, glee + 0.7);
    }
    pops = pops.filter(p => p.t > 0);
    slide = slide.map(v => Math.max(0, v - 0.06)); shake = shake.map(v => Math.max(0, v - 0.05));
    heat = heat.map(v => v * 0.88); bounce = bounce.map(v => Math.max(0, v - 0.03));
    for (const q of rings) { q.r += 0.75; q.life -= 0.035; } rings = rings.filter(q => q.life > 0);
    for (const q of rockets) {
      q.y -= q.v; q.v *= 0.985; if (clock % 2) sparks.push({ x: q.x, y: q.y + 2, vx: between(-0.08, 0.08), vy: 0.15, life: 24, size: 0.8, c: '#ffd98a' });
      if (q.y <= q.top) { q.gone = true; firework(q.x, q.y, q.c); rings.push({ x: q.x, y: q.y, r: 2, life: 1, c: q.c }); }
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
    const to = anyNext(), words = [`You cleared every grain of ${level.name}.`];
    if (starred) words.push(`You beat the clock with ${minutes(timing ? timing.left : 0)} to spare and earned a gold star!`);
    if (opened !== undefined) words.push(`${L.defs[opened].name} is now unlocked.`);
    if (to === undefined) words.push('You have cleared every picture. You can play any of them again.');
    ask('Picture cleared!', words.join(' '), to === undefined ? 'Choose a picture' : 'Next picture', () => (to === undefined ? showLevels() : start(to)), 'Play again', () => start(index), true);
  }
  let thumbs = [], thumbTimer;
  const PARTS = ['Gentle', 'Steady', 'Tricky', 'Expert', 'New: easier', 'New: harder'];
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
    const due = L.trails.map(nextIn).filter(i => i !== undefined).map(i => L.defs[i].name);
    $('count').textContent = due.length ? `${done.length} of ${L.path.length} cleared. Up next: ${due.join(', or from the new pictures, ')}.` : 'Every picture is open.';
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
    ahead = game.status === 'playing' && !calm.matches ? Math.min(1, owed) : 0; drift = calm.matches ? 0 : Math.min(1, owedFx);
    draw(); if (++frames % 2 || !lite) Scene.draw(calm.matches ? 0 : clock + drift, sand, picture, (night ? 0.55 : 1) * (finale ? 1.25 : 1), calm.matches, lite);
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
    start(open(last) ? last : anyNext() ?? L.path[0]);
  }
  window.sandSort = { get game() { return game; }, tap, start, get speed() { return speed; }, get lite() { return lite; }, keep }; // for testing
  requestAnimationFrame(t => { before = t; frame(t); });
})();
