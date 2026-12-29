// The pictures and their buckets. Each picture is painted grain by grain on an 80 x 80 board.
(function (root) {
  const N = 80, BUCKET = 150;
  const [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, BROWN, CREAM, PINK, SKY] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  // Every shape takes a colour and, if wanted, a light function: (x, y) => -1 (dark) to 1 (bright).
  function board(bg, light) {
    const px = new Uint8Array(N * N), lum = new Float32Array(N * N);
    const api = {
      px, lum,
      each(test, c, light) {
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (test(x, y)) { px[y * N + x] = c; lum[y * N + x] = light ? light(x, y) : 0; }
        return api;
      },
      rect: (x0, y0, x1, y1, c, l) => api.each((x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1, c, l),
      oval: (cx, cy, rx, ry, c, l = ball(cx, cy, Math.max(rx, ry))) => api.each((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c, l),
      line: (x0, y0, x1, y1, w, c, l) => api.each((x, y) => {
        const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= w;
      }, c, l),
      shape: (pts, c, l) => api.each((x, y) => {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      }, c, l),
      cloud: (x, y, k) => api.oval(x, y, 7 * k, 3.5 * k, CREAM).oval(x - 2 * k, y - 2.5 * k, 3.6 * k, 3.6 * k, CREAM).oval(x + 3 * k, y - 1.5 * k, 3 * k, 3 * k, CREAM),
    };
    return api.each(() => true, bg, light);
  }
  const ball = (cx, cy, r) => (x, y) => -((x - cx) * 0.6 + (y - cy) * 0.8) / r;       // lit from the top left
  const tube = (cx, r) => x => 0.5 - Math.abs(x - cx + r * 0.35) / r * 1.1;            // a rounded upright shape
  const fade = (y0, y1, a = -0.7, b = 0.9) => (x, y) => a + (b - a) * Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
  const waves = (x, y) => Math.sin(x * 0.35 + Math.sin(y * 0.9) * 2) * 0.6 + Math.sin(y * 1.1) * 0.35;
  const tufts = (x, y) => Math.sin(x * 1.3) * 0.5 + (y % 3 ? 0 : 0.3);
  const planks = (x, y) => (y % 5 === 0 ? -0.9 : 0.15);
  const lawn = (y0, amp = 2) => (x, y) => y >= y0 + Math.sin(x * 0.13) * amp + (x % 5 === 0 ? -2 : x % 3 === 0 ? -1 : 0);

  // slots: belt spaces. columns: bucket columns. mix: how jumbled the buckets are.
  // hidden: share of "?" buckets. locked: share of padlocked buckets. sky: page colours behind the game.
  // Add new pictures at the END: the player's "cleared" ticks are stored by position.
  const defs = [
    { name: 'Sunset', slots: 5, columns: 3, mix: 9, seed: 1, order: '5555553555255552553223222532222222223222232', sky: ['#3d2348', '#8a3f4f'], paint: () =>
      board(ORANGE, fade(0, 48)).oval(40, 45, 19, 19, YELLOW, fade(26, 48, 1, -0.2)).rect(0, 48, 79, 79, BLUE, waves)
        .oval(40, 53, 18, 1.6, YELLOW).oval(41, 59, 13, 1.6, YELLOW).oval(39, 65, 9, 1.4, YELLOW).oval(40, 71, 5, 1.2, YELLOW) },
    { name: 'Tulip', slots: 5, columns: 3, mix: 9, seed: 1, order: '7777aa7a47aa4aaaaaaa4aaaaaaaaaa41aaaa1aa1a1', sky: ['#173a4d', '#2c6a63'], paint: () =>
      board(SKY, fade(0, 70)).rect(38, 36, 41, 70, GREEN, tube(39.5, 2.5))
        .shape([[39, 68], [30, 62], [18, 42], [15, 34], [27, 42], [37, 56]], GREEN, (x, y) => (x + y * 0.4 > 52 ? 0.6 : -0.3))
        .shape([[41, 68], [50, 62], [62, 44], [65, 36], [53, 44], [43, 57]], GREEN, (x, y) => (x - y * 0.4 > 32 ? 0.5 : -0.4))
        .shape([[26, 10], [33, 18], [40, 6], [47, 18], [54, 10], [55, 26], [50, 36], [40, 40], [30, 36], [25, 26]], RED, ball(38, 24, 18))
        .shape([[40, 8], [47, 22], [45, 36], [40, 39], [35, 36], [33, 22]], RED, (x, y) => 0.9 - Math.abs(x - 40) * 0.16)
        .each((x, y) => y >= 69 + Math.sin(x * 0.2), BROWN, (x, y) => Math.sin(x * 1.7 + y * 2.3) * 0.6) },
    { name: 'Little fish', slots: 6, columns: 4, mix: 9, seed: 3, order: '33355353535552582555522558522552555525855525', sky: ['#0d2c4f', '#1d5f7d'], paint: () =>
      board(BLUE, (x, y) => 0.8 - y / 45 + Math.sin((x + y * 0.5) * 0.25) * 0.25)
        .shape([[52, 36], [73, 20], [69, 36], [73, 52]], ORANGE, (x, y) => Math.sin(Math.atan2(y - 36, x - 48) * 22) * 0.6)
        .shape([[26, 22], [38, 11], [48, 24]], ORANGE, (x) => Math.sin(x * 1.2) * 0.6).shape([[32, 50], [40, 59], [46, 48]], ORANGE, (x) => Math.sin(x * 1.2) * 0.6)
        .oval(33, 36, 25, 17, ORANGE)
        .each((x, y) => ((x - 33) / 25) ** 2 + ((y - 36) / 17) ** 2 <= 1 && (Math.abs(x - 28 + ((y - 36) / 9) ** 2) < 3 || Math.abs(x - 45 + ((y - 36) / 9) ** 2) < 2.4), CREAM, ball(33, 36, 25))
        .oval(17, 32, 4.4, 4.4, CREAM).oval(16.4, 32, 2.2, 2.2, BLUE, () => -1)
        .oval(8, 18, 2.4, 2.4, CREAM).oval(12, 10, 1.8, 1.8, CREAM).oval(7, 4, 1.3, 1.3, CREAM)
        .each((x, y) => y >= 69 + Math.sin(x * 0.18) * 2, YELLOW, (x, y) => Math.sin(x * 0.4 + y * 1.4) * 0.6) },
    { name: 'Toadstool', slots: 5, columns: 4, mix: 7, seed: 1, order: '4444aa8aa48a1a8aaa1aa8a1aa1a8a1aaa111aa8a1', sky: ['#17394a', '#3c6b4a'], paint: () =>
      board(SKY, fade(0, 70)).each((x, y) => y >= 36 && y <= 72 && Math.abs(x - 40) <= 8 + ((y - 52) / 9) ** 2 * 0.9, CREAM, tube(40, 11))
        .each((x, y) => y <= 42 && ((x - 40) / 32) ** 2 + ((y - 40) / 31) ** 2 <= 1, RED, ball(38, 30, 30))
        .rect(12, 41, 68, 43, CREAM, () => -0.8)
        .oval(28, 22, 5, 4.4, CREAM).oval(46, 16, 4.4, 3.6, CREAM).oval(55, 29, 5, 4.6, CREAM).oval(39, 32, 4, 3.6, CREAM).oval(17, 35, 3, 3, CREAM)
        .rect(64, 60, 67, 72, CREAM, tube(65.5, 2.5)).each((x, y) => y <= 62 && ((x - 65.5) / 7) ** 2 + ((y - 62) / 8) ** 2 <= 1, RED, ball(65, 58, 7))
        .each(lawn(70), GREEN, tufts) },
    { name: 'Sailing boat', slots: 7, columns: 4, mix: 9, seed: 1, order: '55555a55577a7a5aa71aa8aaa1aaa8a1aa71a38aa1a3', sky: ['#12354f', '#2b6f86'], paint: () =>
      board(SKY, fade(0, 62)).oval(66, 13, 9, 9, YELLOW).rect(37, 6, 39, 56, BROWN, tube(38, 2))
        .each((x, y) => x > 40 && y >= 9 && y <= 48 && x - 40 <= Math.sin((y - 9) / 39 * 1.75) * 27, RED, (x, y) => 0.7 - (x - 40) / 18 + (y % 13 === 0 ? -0.6 : 0))
        .each((x, y) => x < 36 && y >= 16 && y <= 48 && 36 - x <= Math.sin((y - 16) / 32 * 1.7) * 21, CREAM, (x, y) => 0.8 - (36 - x) / 11 + (y % 11 === 0 ? -0.7 : 0))
        .each((x, y) => y >= 52 && y <= 65 && x >= 10 + (y - 52) * 0.9 && x <= 72 - (y - 52) * 1.1, BROWN, planks)
        .each((x, y) => y >= 63 + Math.sin(x * 0.4) * 1.3, BLUE, waves) },
    { name: 'Cottage', slots: 7, columns: 4, mix: 7, seed: 1, hidden: 0.2, order: '444a44448a84a7a8aa7aa8aaaa1aaaa81a117311a81', sky: ['#1b3550', '#4d6b4b'], paint: () =>
      board(SKY, fade(0, 68)).rect(53, 10, 59, 28, BROWN, planks)
        .rect(17, 34, 62, 70, CREAM, (x, y) => 0.7 - (x - 17) / 40 + (y < 38 ? -0.8 : 0))
        .shape([[40, 5], [73, 36], [7, 36]], RED, (x, y) => (y % 4 === 0 ? -0.8 : (x + (y >> 2) * 3) % 6 === 0 ? -0.5 : 0.3))
        .rect(34, 48, 45, 70, BROWN, x => (x % 4 === 0 ? -0.7 : 0.3)).oval(39.5, 48, 5.8, 4, BROWN)
        .rect(20, 44, 30, 55, BROWN, () => -0.4).rect(21, 45, 24, 49, YELLOW).rect(26, 45, 29, 49, YELLOW).rect(21, 51, 24, 54, YELLOW).rect(26, 51, 29, 54, YELLOW)
        .rect(49, 44, 59, 55, BROWN, () => -0.4).rect(50, 45, 53, 49, YELLOW).rect(55, 45, 58, 49, YELLOW).rect(50, 51, 53, 54, YELLOW).rect(55, 51, 58, 54, YELLOW)
        .oval(43, 59, 1.2, 1.2, YELLOW).each(lawn(69), GREEN, tufts).oval(12, 66, 9, 7, GREEN).oval(70, 67, 8, 6, GREEN) },
    { name: 'Hot-air balloon', slots: 7, columns: 5, mix: 9, seed: 1, hidden: 0.25, order: '44aaaa74aaaaaaaaaaa6aaa3aaa3aa96a3a393936a93', sky: ['#2a2a5e', '#7a4a78'], paint: () => {
      const half = y => (y < 28 ? 25 * Math.sqrt(Math.max(0, 1 - ((y - 28) / 25) ** 2)) : 25 * Math.cos((y - 28) / 27 * 1.25)), stripes = [PURPLE, YELLOW, PINK, YELLOW, PURPLE];
      const b = board(SKY, fade(0, 74));
      stripes.forEach((c, i) => b.each((x, y) => {
        const h = half(y), u = Math.asin(Math.max(-1, Math.min(1, (x - 40) / h))) / Math.PI + 0.5;
        return y >= 3 && y <= 54 && Math.abs(x - 40) <= h && Math.min(4, Math.floor(u * 5)) === i;
      }, c, ball(40, 28, 26)));
      return b.line(33, 54, 35, 62, 0.6, BROWN).line(47, 54, 45, 62, 0.6, BROWN).rect(33, 61, 47, 70, BROWN, (x, y) => ((x >> 1) + (y >> 1)) % 2 ? 0.5 : -0.5)
        .each((x, y) => y >= 74 + Math.sin(x * 0.11) * 2.5, GREEN, tufts);
    } },
    { name: 'Lighthouse', slots: 7, columns: 5, mix: 7, seed: 3, hidden: 0.3, order: '5567657651866666666666866636663186366763168', sky: ['#1b1740', '#2f3f73'], paint: () => {
      const wall = (x, y) => y >= 22 && y <= 66 && Math.abs(x - 38) <= 7 + (y - 22) * 0.12;
      return board(PURPLE, fade(0, 66, -0.9, 0.7)).oval(13, 14, 7, 7, CREAM)
        .shape([[42, 14], [79, 3], [79, 27], [42, 18]], YELLOW, x => 1 - (x - 42) / 24)
        .each(wall, CREAM, tube(38, 12)).each((x, y) => wall(x, y) && Math.floor((y - 22) / 8) % 2 === 1, RED, tube(38, 12))
        .rect(32, 11, 44, 20, YELLOW, tube(38, 7)).rect(37, 11, 39, 20, CREAM).rect(28, 20, 48, 22, BROWN)
        .shape([[38, 2], [47, 11], [29, 11]], RED, ball(38, 7, 8)).rect(36, 58, 41, 66, BROWN)
        .each((x, y) => y >= 72 - 10 * Math.max(0, 1 - ((x - 38) / 27) ** 2) + Math.sin(x * 0.9), BROWN, (x, y) => Math.sin(x * 0.7 + y) * 0.7)
        .each((x, y) => y >= 71 + Math.sin(x * 0.35) * 1.5, BLUE, waves);
    } },
    { name: 'Rainbow', slots: 8, columns: 4, mix: 7, seed: 1, locked: 0.12, order: '444488446aa8a53642823512a1a2aaaaa1aaa4a312a', sky: ['#1d3a63', '#4f7f8f'], paint: () => {
      const b = board(SKY, fade(0, 70));
      [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE].forEach((c, i) => b.each((x, y) => { const d = Math.hypot(x - 40, y - 62); return d <= 38 + 14 - i * 5.5 - 5 && d > 38 + 14 - i * 5.5 - 10.5; }, c, (x, y) => 0.6 - (y - 15) / 50));
      return b.cloud(12, 62, 1.7).cloud(66, 62, 1.7).each((x, y) => y >= 69 + Math.sin(x * 0.12 + 1) * 3, GREEN, tufts);
    } },
    { name: 'Butterfly', slots: 8, columns: 4, mix: 7, seed: 2, hidden: 0.15, locked: 0.12, order: 'aaaa6aa6aaa62a26869aa9aaa3696a9a7296937a69', sky: ['#143d3f', '#3f7a5a'], paint: () => {
      const b = board(SKY, fade(0, 80));
      for (const s of [-1, 1]) {
        const X = d => 39.5 + s * d;
        b.oval(X(19), 28, 18, 20, PURPLE).oval(X(15), 57, 13, 15, PURPLE).oval(X(19), 28, 13.5, 15, PINK).oval(X(15), 57, 9, 10.5, ORANGE)
          .oval(X(21), 24, 5.5, 6, YELLOW).oval(X(15), 58, 3.6, 4.4, YELLOW).oval(X(30), 39, 2, 2, CREAM).oval(X(33), 32, 1.6, 1.6, CREAM)
          .line(X(1), 20, X(8), 6, 0.8, BROWN).oval(X(8.5), 5, 1.8, 1.8, BROWN);
      }
      return b.oval(39.5, 42, 3.2, 24, BROWN, (x, y) => (y % 5 === 0 ? -0.8 : 0.4)).oval(39.5, 19, 4, 4.4, BROWN);
    } },
    { name: 'Rocket', slots: 7, columns: 5, mix: 16, seed: 1, hidden: 0.2, sky: ['#120f33', '#432a6b'], paint: () => {
      const b = board(PURPLE, (x, y) => Math.sin(x * 0.09 + y * 0.05) * 0.5 - 0.4), h = y => (y < 30 ? 12 * Math.sin((y - 4) / 26 * 1.5708) : 12 - (y - 30) * 0.08);
      [[8, 10], [20, 24], [66, 8], [72, 26], [10, 44]].forEach(([x, y]) => b.each((a, c) => Math.abs(a - x) + Math.abs(c - y) <= 2, YELLOW, () => 1));
      return b.oval(64, 45, 7, 7, PINK).line(54, 47, 74, 42, 0.9, CREAM)
        .shape([[28, 42], [14, 58], [14, 66], [30, 58]], RED, ball(20, 54, 12)).shape([[52, 42], [66, 58], [66, 66], [50, 58]], RED, ball(58, 54, 12))
        .shape([[32, 60], [48, 60], [46, 71], [40, 79.5], [34, 71]], ORANGE, x => 0.8 - Math.abs(x - 40) / 6).shape([[36, 60], [44, 60], [40, 73]], YELLOW, () => 0.8)
        .each((x, y) => y >= 4 && y <= 60 && Math.abs(x - 40) <= h(y), CREAM, tube(40, 12)).each((x, y) => y >= 4 && y <= 19 && Math.abs(x - 40) <= h(y), RED, tube(40, 12))
        .oval(40, 32, 6.6, 6.6, RED).oval(40, 32, 4.8, 4.8, BLUE).rect(29, 54, 51, 57, RED, tube(40, 11));
    } },
    { name: 'Night owl', slots: 6, columns: 5, mix: 9, seed: 1, hidden: 0.2, locked: 0.15, order: '554775785575755558557855575835527585237685', sky: ['#0c1d3f', '#28406b'], paint: () => {
      const b = board(BLUE, fade(0, 80, -0.9, 0.4)).oval(62, 16, 12, 12, YELLOW);
      b.shape([[22, 22], [24, 6], [36, 16]], BROWN).shape([[56, 22], [54, 6], [42, 16]], BROWN).oval(39, 42, 20, 28, BROWN)
        .oval(39, 50, 12.5, 18, CREAM, (x, y) => ((x + (Math.floor(y / 4) % 2) * 3) % 6 < 2 && y % 4 < 2 ? -0.9 : 0.4))
        .oval(21.5, 46, 5, 17, BROWN, (x, y) => (y % 5 === 0 ? -0.9 : 0.1)).oval(56.5, 46, 5, 17, BROWN, (x, y) => (y % 5 === 0 ? -0.9 : 0.1));
      for (const x of [30, 48]) b.oval(x, 26, 8.6, 8.6, CREAM).oval(x, 26, 6.2, 6.2, ORANGE).oval(x, 26, 3.4, 3.4, PURPLE, () => -1).oval(x - 1.4, 24.4, 1.2, 1.2, CREAM);
      return b.shape([[35.5, 30], [42.5, 30], [39, 38]], ORANGE).rect(0, 69, 79, 74, BROWN, (x, y) => (y === 69 ? 0.8 : Math.sin(x * 0.3 + y * 2) * 0.6))
        .oval(33, 69, 3.4, 2, ORANGE).oval(45, 69, 3.4, 2, ORANGE).oval(8, 66, 7, 3, GREEN).oval(70, 66, 8, 3.4, GREEN).oval(74, 77, 6, 2.6, GREEN);
    } },
  ];

  function random(seed) { // small repeatable random number generator
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function build(def, seed = def.seed) {
    const rnd = random(seed * 7919), { px, lum } = def.paint();
    const grid = new Uint8Array(N * N), depths = {};
    for (let y = N - 1; y >= 0; y--) for (let x = 0; x < N; x++) {
      const i = y * N + x, c = px[i];
      const light = Math.round(3 + Math.max(-1, Math.min(1, lum[i])) * 2.4 + (rnd() * 2 - 1)); // 0 dark to 7 bright
      grid[i] = c | (Math.max(0, Math.min(7, light)) << 4);
      (depths[c] = depths[c] || []).push(N - y);
    }
    // Share each colour between buckets so they add up exactly, then line them up roughly
    // in a known winning order (def.order, worked out by test/tune.js), jumbled by `mix` places.
    const buckets = [], places = {};
    [...(def.order || '')].forEach((ch, i) => (places[parseInt(ch, 16)] = places[parseInt(ch, 16)] || []).push(i));
    for (const c of Object.keys(depths)) {
      const list = depths[c], n = Math.max(1, Math.round(list.length / BUCKET));
      for (let k = 0; k < n; k++) {
        const from = Math.floor(k * list.length / n), to = Math.floor((k + 1) * list.length / n);
        buckets.push({ colour: +c, need: to - from, size: to - from,
          key: (places[c] ? places[c][k] : list[(from + to) >> 1]) + (rnd() * 2 - 1) * def.mix, hidden: rnd() < (def.hidden || 0), wantLock: rnd() < (def.locked || 0) });
      }
    }
    buckets.sort((a, b) => a.key - b.key);
    const columns = Array.from({ length: def.columns }, () => []);
    buckets.forEach(({ key, wantLock, ...b }, i) => {
      // A padlock opens after about 60% of the buckets ahead of it have been filled.
      const lock = wantLock && i > 7 ? Math.floor(i * 0.6) : 0;
      columns[i % def.columns].push({ id: i, ...b, hidden: b.hidden && !lock, lock });
    });
    return { name: def.name, slots: def.slots, grid, columns };
  }

  const api = { defs, build, random };
  if (typeof module !== 'undefined') module.exports = api; else root.Levels = api;
})(this);
