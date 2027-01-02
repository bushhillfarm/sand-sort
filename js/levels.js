// The pictures and their buckets. Each picture is painted grain by grain, on an 80 x 80 board or a finer 120 x 120 one.
(function (root) {
  const BUCKET = 150; // about how many grains a bucket holds (in proportion for finer sand)
  const [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, BROWN, CREAM, PINK, SKY, TEAL, MIDNIGHT] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  // Every shape takes a colour and, if wanted, a light function: (x, y) => -1 (dark) to 1 (bright).
  function board(bg, light, N = 80) {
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
  // hidden: share of "?" buckets. locked: share of padlocked buckets.
  // roped: chance that two neighbours are tied together. ice: frozen blocks [x0, y0, x1, y1, buckets to fill before it melts]. sky: page colours behind the game.
  // Add new pictures at the END: the player's "cleared" ticks are stored by position. Then give them a place in `path`, below.
  const defs = [
    { name: 'Sunset', slots: 5, columns: 3, mix: 9, seed: 1, order: '5555553555255552553223222532222222223222232', mood: 'motes', sky: ['#3d2348', '#8a3f4f'], paint: () =>
      board(ORANGE, fade(0, 48)).oval(40, 45, 19, 19, YELLOW, fade(26, 48, 1, -0.2)).rect(0, 48, 79, 79, BLUE, waves)
        .oval(40, 53, 18, 1.6, YELLOW).oval(41, 59, 13, 1.6, YELLOW).oval(39, 65, 9, 1.4, YELLOW).oval(40, 71, 5, 1.2, YELLOW) },
    { name: 'Tulip', slots: 5, columns: 3, mix: 9, seed: 1, order: '7777aa7a47aa4aaaaaaa4aaaaaaaaaa41aaaa1aa1a1', mood: 'petals', sky: ['#173a4d', '#2c6a63'], paint: () =>
      board(SKY, fade(0, 70)).rect(38, 36, 41, 70, GREEN, tube(39.5, 2.5))
        .shape([[39, 68], [30, 62], [18, 42], [15, 34], [27, 42], [37, 56]], GREEN, (x, y) => (x + y * 0.4 > 52 ? 0.6 : -0.3))
        .shape([[41, 68], [50, 62], [62, 44], [65, 36], [53, 44], [43, 57]], GREEN, (x, y) => (x - y * 0.4 > 32 ? 0.5 : -0.4))
        .shape([[26, 10], [33, 18], [40, 6], [47, 18], [54, 10], [55, 26], [50, 36], [40, 40], [30, 36], [25, 26]], RED, ball(38, 24, 18))
        .shape([[40, 8], [47, 22], [45, 36], [40, 39], [35, 36], [33, 22]], RED, (x, y) => 0.9 - Math.abs(x - 40) * 0.16)
        .each((x, y) => y >= 69 + Math.sin(x * 0.2), BROWN, (x, y) => Math.sin(x * 1.7 + y * 2.3) * 0.6) },
    { name: 'Little fish', slots: 6, columns: 4, mix: 9, seed: 3, order: '33355353535552582555522558522552555525855525', mood: 'bubbles', sky: ['#0d2c4f', '#1d5f7d'], paint: () =>
      board(BLUE, (x, y) => 0.8 - y / 45 + Math.sin((x + y * 0.5) * 0.25) * 0.25)
        .shape([[52, 36], [73, 20], [69, 36], [73, 52]], ORANGE, (x, y) => Math.sin(Math.atan2(y - 36, x - 48) * 22) * 0.6)
        .shape([[26, 22], [38, 11], [48, 24]], ORANGE, (x) => Math.sin(x * 1.2) * 0.6).shape([[32, 50], [40, 59], [46, 48]], ORANGE, (x) => Math.sin(x * 1.2) * 0.6)
        .oval(33, 36, 25, 17, ORANGE)
        .each((x, y) => ((x - 33) / 25) ** 2 + ((y - 36) / 17) ** 2 <= 1 && (Math.abs(x - 28 + ((y - 36) / 9) ** 2) < 3 || Math.abs(x - 45 + ((y - 36) / 9) ** 2) < 2.4), CREAM, ball(33, 36, 25))
        .oval(17, 32, 4.4, 4.4, CREAM).oval(16.4, 32, 2.2, 2.2, BLUE, () => -1)
        .oval(8, 18, 2.4, 2.4, CREAM).oval(12, 10, 1.8, 1.8, CREAM).oval(7, 4, 1.3, 1.3, CREAM)
        .each((x, y) => y >= 69 + Math.sin(x * 0.18) * 2, YELLOW, (x, y) => Math.sin(x * 0.4 + y * 1.4) * 0.6) },
    { name: 'Toadstool', slots: 5, columns: 4, mix: 7, seed: 1, order: '4444aa8aa48a1a8aaa1aa8a1aa1a8a1aaa111aa8a1', mood: 'fireflies', sky: ['#17394a', '#3c6b4a'], paint: () =>
      board(SKY, fade(0, 70)).each((x, y) => y >= 36 && y <= 72 && Math.abs(x - 40) <= 8 + ((y - 52) / 9) ** 2 * 0.9, CREAM, tube(40, 11))
        .each((x, y) => y <= 42 && ((x - 40) / 32) ** 2 + ((y - 40) / 31) ** 2 <= 1, RED, ball(38, 30, 30))
        .rect(12, 41, 68, 43, CREAM, () => -0.8)
        .oval(28, 22, 5, 4.4, CREAM).oval(46, 16, 4.4, 3.6, CREAM).oval(55, 29, 5, 4.6, CREAM).oval(39, 32, 4, 3.6, CREAM).oval(17, 35, 3, 3, CREAM)
        .rect(64, 60, 67, 72, CREAM, tube(65.5, 2.5)).each((x, y) => y <= 62 && ((x - 65.5) / 7) ** 2 + ((y - 62) / 8) ** 2 <= 1, RED, ball(65, 58, 7))
        .each(lawn(70), GREEN, tufts) },
    { name: 'Sailing boat', slots: 7, columns: 4, mix: 9, seed: 1, order: '55555a55577a7a5aa71aa8aaa1aaa8a1aa71a38aa1a3', mood: 'motes', sky: ['#12354f', '#2b6f86'], paint: () =>
      board(SKY, fade(0, 62)).oval(66, 13, 9, 9, YELLOW).rect(37, 6, 39, 56, BROWN, tube(38, 2))
        .each((x, y) => x > 40 && y >= 9 && y <= 48 && x - 40 <= Math.sin((y - 9) / 39 * 1.75) * 27, RED, (x, y) => 0.7 - (x - 40) / 18 + (y % 13 === 0 ? -0.6 : 0))
        .each((x, y) => x < 36 && y >= 16 && y <= 48 && 36 - x <= Math.sin((y - 16) / 32 * 1.7) * 21, CREAM, (x, y) => 0.8 - (36 - x) / 11 + (y % 11 === 0 ? -0.7 : 0))
        .each((x, y) => y >= 52 && y <= 65 && x >= 10 + (y - 52) * 0.9 && x <= 72 - (y - 52) * 1.1, BROWN, planks)
        .each((x, y) => y >= 63 + Math.sin(x * 0.4) * 1.3, BLUE, waves) },
    { name: 'Cottage', slots: 7, columns: 4, mix: 7, seed: 1, hidden: 0.2, order: '444a44448a84a7a8aa7aa8aaaa1aaaa81a117311a81', mood: 'fireflies', sky: ['#1b3550', '#4d6b4b'], paint: () =>
      board(SKY, fade(0, 68)).rect(53, 10, 59, 28, BROWN, planks)
        .rect(17, 34, 62, 70, CREAM, (x, y) => 0.7 - (x - 17) / 40 + (y < 38 ? -0.8 : 0))
        .shape([[40, 5], [73, 36], [7, 36]], RED, (x, y) => (y % 4 === 0 ? -0.8 : (x + (y >> 2) * 3) % 6 === 0 ? -0.5 : 0.3))
        .rect(34, 48, 45, 70, BROWN, x => (x % 4 === 0 ? -0.7 : 0.3)).oval(39.5, 48, 5.8, 4, BROWN)
        .rect(20, 44, 30, 55, BROWN, () => -0.4).rect(21, 45, 24, 49, YELLOW).rect(26, 45, 29, 49, YELLOW).rect(21, 51, 24, 54, YELLOW).rect(26, 51, 29, 54, YELLOW)
        .rect(49, 44, 59, 55, BROWN, () => -0.4).rect(50, 45, 53, 49, YELLOW).rect(55, 45, 58, 49, YELLOW).rect(50, 51, 53, 54, YELLOW).rect(55, 51, 58, 54, YELLOW)
        .oval(43, 59, 1.2, 1.2, YELLOW).each(lawn(69), GREEN, tufts).oval(12, 66, 9, 7, GREEN).oval(70, 67, 8, 6, GREEN) },
    { name: 'Hot-air balloon', slots: 7, columns: 5, mix: 9, seed: 1, hidden: 0.25, order: '44aaaa74aaaaaaaaaaa6aaa3aaa3aa96a3a393936a93', mood: 'motes', sky: ['#2a2a5e', '#7a4a78'], paint: () => {
      const half = y => (y < 28 ? 25 * Math.sqrt(Math.max(0, 1 - ((y - 28) / 25) ** 2)) : 25 * Math.cos((y - 28) / 27 * 1.25)), stripes = [PURPLE, YELLOW, PINK, YELLOW, PURPLE];
      const b = board(SKY, fade(0, 74));
      stripes.forEach((c, i) => b.each((x, y) => {
        const h = half(y), u = Math.asin(Math.max(-1, Math.min(1, (x - 40) / h))) / Math.PI + 0.5;
        return y >= 3 && y <= 54 && Math.abs(x - 40) <= h && Math.min(4, Math.floor(u * 5)) === i;
      }, c, ball(40, 28, 26)));
      return b.line(33, 54, 35, 62, 0.6, BROWN).line(47, 54, 45, 62, 0.6, BROWN).rect(33, 61, 47, 70, BROWN, (x, y) => ((x >> 1) + (y >> 1)) % 2 ? 0.5 : -0.5)
        .each((x, y) => y >= 74 + Math.sin(x * 0.11) * 2.5, GREEN, tufts);
    } },
    { name: 'Lighthouse', slots: 7, columns: 5, mix: 7, seed: 3, hidden: 0.3, order: '5567657651866666666666866636663186366763168', mood: 'stars', sky: ['#1b1740', '#2f3f73'], paint: () => {
      const wall = (x, y) => y >= 22 && y <= 66 && Math.abs(x - 38) <= 7 + (y - 22) * 0.12;
      return board(PURPLE, fade(0, 66, -0.9, 0.7)).oval(13, 14, 7, 7, CREAM)
        .shape([[42, 14], [79, 3], [79, 27], [42, 18]], YELLOW, x => 1 - (x - 42) / 24)
        .each(wall, CREAM, tube(38, 12)).each((x, y) => wall(x, y) && Math.floor((y - 22) / 8) % 2 === 1, RED, tube(38, 12))
        .rect(32, 11, 44, 20, YELLOW, tube(38, 7)).rect(37, 11, 39, 20, CREAM).rect(28, 20, 48, 22, BROWN)
        .shape([[38, 2], [47, 11], [29, 11]], RED, ball(38, 7, 8)).rect(36, 58, 41, 66, BROWN)
        .each((x, y) => y >= 72 - 10 * Math.max(0, 1 - ((x - 38) / 27) ** 2) + Math.sin(x * 0.9), BROWN, (x, y) => Math.sin(x * 0.7 + y) * 0.7)
        .each((x, y) => y >= 71 + Math.sin(x * 0.35) * 1.5, BLUE, waves);
    } },
    { name: 'Rainbow', slots: 8, columns: 4, mix: 7, seed: 1, locked: 0.12, order: '444488446aa8a53642823512a1a2aaaaa1aaa4a312a', mood: 'motes', sky: ['#1d3a63', '#4f7f8f'], paint: () => {
      const b = board(SKY, fade(0, 70));
      [RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE].forEach((c, i) => b.each((x, y) => { const d = Math.hypot(x - 40, y - 62); return d <= 38 + 14 - i * 5.5 - 5 && d > 38 + 14 - i * 5.5 - 10.5; }, c, (x, y) => 0.6 - (y - 15) / 50));
      return b.cloud(12, 62, 1.7).cloud(66, 62, 1.7).each((x, y) => y >= 69 + Math.sin(x * 0.12 + 1) * 3, GREEN, tufts);
    } },
    { name: 'Butterfly', slots: 8, columns: 4, mix: 7, seed: 2, hidden: 0.15, locked: 0.12, order: 'aaaa6aa6aaa62a26869aa9aaa3696a9a7296937a69', mood: 'petals', sky: ['#143d3f', '#3f7a5a'], paint: () => {
      const b = board(SKY, fade(0, 80));
      for (const s of [-1, 1]) {
        const X = d => 39.5 + s * d;
        b.oval(X(19), 28, 18, 20, PURPLE).oval(X(15), 57, 13, 15, PURPLE).oval(X(19), 28, 13.5, 15, PINK).oval(X(15), 57, 9, 10.5, ORANGE)
          .oval(X(21), 24, 5.5, 6, YELLOW).oval(X(15), 58, 3.6, 4.4, YELLOW).oval(X(30), 39, 2, 2, CREAM).oval(X(33), 32, 1.6, 1.6, CREAM)
          .line(X(1), 20, X(8), 6, 0.8, BROWN).oval(X(8.5), 5, 1.8, 1.8, BROWN);
      }
      return b.oval(39.5, 42, 3.2, 24, BROWN, (x, y) => (y % 5 === 0 ? -0.8 : 0.4)).oval(39.5, 19, 4, 4.4, BROWN);
    } },
    { name: 'Rocket', slots: 7, columns: 5, mix: 16, seed: 1, hidden: 0.2, mood: 'stars', sky: ['#120f33', '#432a6b'], paint: () => {
      const b = board(PURPLE, (x, y) => Math.sin(x * 0.09 + y * 0.05) * 0.5 - 0.4), h = y => (y < 30 ? 12 * Math.sin((y - 4) / 26 * 1.5708) : 12 - (y - 30) * 0.08);
      [[8, 10], [20, 24], [66, 8], [72, 26], [10, 44]].forEach(([x, y]) => b.each((a, c) => Math.abs(a - x) + Math.abs(c - y) <= 2, YELLOW, () => 1));
      return b.oval(64, 45, 7, 7, PINK).line(54, 47, 74, 42, 0.9, CREAM)
        .shape([[28, 42], [14, 58], [14, 66], [30, 58]], RED, ball(20, 54, 12)).shape([[52, 42], [66, 58], [66, 66], [50, 58]], RED, ball(58, 54, 12))
        .shape([[32, 60], [48, 60], [46, 71], [40, 79.5], [34, 71]], ORANGE, x => 0.8 - Math.abs(x - 40) / 6).shape([[36, 60], [44, 60], [40, 73]], YELLOW, () => 0.8)
        .each((x, y) => y >= 4 && y <= 60 && Math.abs(x - 40) <= h(y), CREAM, tube(40, 12)).each((x, y) => y >= 4 && y <= 19 && Math.abs(x - 40) <= h(y), RED, tube(40, 12))
        .oval(40, 32, 6.6, 6.6, RED).oval(40, 32, 4.8, 4.8, BLUE).rect(29, 54, 51, 57, RED, tube(40, 11));
    } },
    { name: 'Night owl', slots: 6, columns: 5, mix: 9, seed: 1, hidden: 0.2, locked: 0.15, order: '554775785575755558557855575835527585237685', mood: 'fireflies', sky: ['#0c1d3f', '#28406b'], paint: () => {
      const b = board(BLUE, fade(0, 80, -0.9, 0.4)).oval(62, 16, 12, 12, YELLOW);
      b.shape([[22, 22], [24, 6], [36, 16]], BROWN).shape([[56, 22], [54, 6], [42, 16]], BROWN).oval(39, 42, 20, 28, BROWN)
        .oval(39, 50, 12.5, 18, CREAM, (x, y) => ((x + (Math.floor(y / 4) % 2) * 3) % 6 < 2 && y % 4 < 2 ? -0.9 : 0.4))
        .oval(21.5, 46, 5, 17, BROWN, (x, y) => (y % 5 === 0 ? -0.9 : 0.1)).oval(56.5, 46, 5, 17, BROWN, (x, y) => (y % 5 === 0 ? -0.9 : 0.1));
      for (const x of [30, 48]) b.oval(x, 26, 8.6, 8.6, CREAM).oval(x, 26, 6.2, 6.2, ORANGE).oval(x, 26, 3.4, 3.4, PURPLE, () => -1).oval(x - 1.4, 24.4, 1.2, 1.2, CREAM);
      return b.shape([[35.5, 30], [42.5, 30], [39, 38]], ORANGE).rect(0, 69, 79, 74, BROWN, (x, y) => (y === 69 ? 0.8 : Math.sin(x * 0.3 + y * 2) * 0.6))
        .oval(33, 69, 3.4, 2, ORANGE).oval(45, 69, 3.4, 2, ORANGE).oval(8, 66, 7, 3, GREEN).oval(70, 66, 8, 3.4, GREEN).oval(74, 77, 6, 2.6, GREEN);
    } },
    { name: 'Snowman', slots: 6, columns: 4, mix: 9, seed: 1, ice: [[5, 60, 20, 74, 5], [60, 22, 74, 36, 14]], order: 'aaa5aa88585a8515585557855555585555557512758', mood: 'snow', sky: ['#10244a', '#4a7396'], paint: () => {
      const b = board(BLUE, fade(0, 66, -0.8, 0.8));
      [[8, 10], [18, 26], [66, 8], [72, 24], [60, 34], [7, 44], [24, 6], [56, 50]].forEach(([x, y]) => b.oval(x, y, 1.7, 1.7, CREAM));
      return b.each((x, y) => y >= 65 + Math.sin(x * 0.1) * 2, SKY, (x, y) => 0.7 - (y - 64) / 14)
        .line(24, 52, 9, 40, 1.1, BROWN).line(14, 44, 10, 48, 0.8, BROWN).line(56, 52, 72, 41, 1.1, BROWN).line(67, 44, 71, 49, 0.8, BROWN)
        .oval(40, 58, 19, 17, CREAM).oval(40, 32, 13, 13, CREAM)
        .rect(31, 5, 49, 20, BROWN, tube(40, 10)).rect(25, 19, 55, 21, BROWN).rect(31, 14, 49, 18, RED, tube(40, 10))
        .oval(35, 29, 1.7, 1.9, BROWN, () => -1).oval(45, 29, 1.7, 1.9, BROWN, () => -1).shape([[39, 31], [54, 35], [39, 36]], ORANGE, (x, y) => (y < 34 ? 0.7 : -0.3))
        .oval(40, 44.5, 13.5, 3.6, RED, x => (x % 5 < 2 ? -0.7 : 0.4)).rect(46, 45, 52, 62, RED, (x, y) => (y % 5 < 2 ? -0.7 : 0.4))
        .oval(39, 54, 1.7, 1.7, BROWN).oval(39, 63, 1.7, 1.7, BROWN);
    } },
    { name: 'Ice cream', slots: 8, columns: 4, mix: 9, seed: 1, hidden: 0.12, ice: [[8, 58, 24, 72, 4], [57, 58, 73, 72, 8], [32, 26, 47, 38, 18]], order: 'aa7aaaaaaaaaa7aaaaaaa4aaaaa9a4aa7a8a859134a8', mood: 'motes', sky: ['#3b2350', '#a35a7a'], paint: () => {
      const b = board(SKY, fade(0, 80)).shape([[22, 44], [58, 44], [40, 79.5]], BROWN, (x, y) => ((x + y) % 7 === 0 || (x - y + 80) % 7 === 0 ? -0.9 : 0.5))
        .oval(29, 38, 13, 11.5, PINK).oval(51, 38, 13, 11.5, GREEN).oval(40, 24, 14, 13, CREAM)
        .each((x, y) => y >= 44 && y <= 48 + Math.sin(x * 0.8) * 2.2 && x >= 22 && x <= 39, PINK).each((x, y) => y >= 44 && y <= 48 + Math.sin(x * 0.8 + 1) * 2.2 && x >= 40 && x <= 58, GREEN);
      [[32, 20], [44, 17], [39, 28], [48, 26], [34, 29]].forEach(([x, y], i) => b.line(x, y, x + 2, y + (i % 2 ? 2 : -2), 0.8, i % 2 ? BLUE : YELLOW));
      return b.oval(40, 9.5, 5, 5, RED).line(40, 6, 46, 1, 0.8, BROWN);
    } },
    { name: 'Cactus', slots: 6, columns: 4, mix: 4, seed: 4, roped: 0.2, mood: 'motes', sky: ['#4a2440', '#b5613f'], paint: () =>
      board(ORANGE, fade(0, 62)).oval(63, 16, 10, 10, YELLOW).shape([[0, 62], [4, 42], [19, 42], [27, 62]], BROWN, planks).shape([[56, 62], [64, 47], [76, 47], [80, 52], [80, 62]], BROWN, planks)
        .each((x, y) => y >= 60 + Math.sin(x * 0.09 + 1) * 3, YELLOW, (x, y) => Math.sin(x * 0.2 + y * 0.9) * 0.6)
        .line(40, 24, 40, 72, 7.5, GREEN, x => Math.sin(x * 1.5) * 0.6 + 0.2)
        .line(40, 52, 22, 52, 4.4, GREEN, x => Math.sin(x * 1.5) * 0.5).line(22, 52, 22, 36, 4.4, GREEN, x => Math.sin(x * 1.5) * 0.5)
        .line(40, 44, 58, 44, 4.2, GREEN, x => Math.sin(x * 1.5) * 0.5).line(58, 44, 58, 31, 4.2, GREEN, x => Math.sin(x * 1.5) * 0.5)
        .oval(40, 14.5, 5.4, 4, PINK).oval(22, 30, 4, 3, PINK).oval(58, 25, 4, 3, PINK).oval(12, 72, 5, 3.4, BROWN).oval(66, 73, 6, 3.4, BROWN) },
    { name: 'Ginger cat', slots: 7, columns: 5, mix: 9, seed: 1, hidden: 0.12, roped: 0.18, order: '77766777826826662666826662682662666286694826', mood: 'stars', sky: ['#241640', '#5b3a6e'], paint: () => {
      const stripes = (x, y) => (y % 9 < 3 && Math.abs(x - 38) > 7 ? -0.9 : 0.35 - (x - 38) / 40);
      const b = board(PURPLE, fade(0, 66, -0.8, 0.7)).oval(64, 14, 9.5, 9.5, CREAM).rect(0, 66, 79, 79, BROWN, planks)
        .line(52, 64, 67, 58, 3.6, ORANGE, stripes).line(67, 58, 66, 42, 3.4, ORANGE, (x, y) => (y % 7 < 3 ? -0.9 : 0.3))
        .oval(38, 50, 17.5, 21, ORANGE, stripes).oval(38, 56, 8.5, 13, CREAM)
        .shape([[24, 24], [25, 6], [37, 15]], ORANGE).shape([[52, 24], [51, 6], [39, 15]], ORANGE).shape([[27, 18], [27.5, 10.5], [33, 15]], PINK).shape([[49, 18], [48.5, 10.5], [43, 15]], PINK)
        .oval(38, 26, 15, 12.5, ORANGE, (x, y) => (y < 20 && x % 5 < 2 ? -0.9 : 0.3)).oval(38, 32, 6.4, 4.4, CREAM);
      for (const x of [31, 45]) b.oval(x, 25, 3.5, 3.7, GREEN).oval(x, 25, 1.2, 3, PURPLE, () => -1);
      return b.oval(38, 30, 1.9, 1.4, PINK).oval(30, 69, 5.4, 3.4, CREAM).oval(46, 69, 5.4, 3.4, CREAM);
    } },
    { name: 'Sea turtle', slots: 7, columns: 5, mix: 16, seed: 3, locked: 0.1, ice: [[4, 60, 18, 73, 4], [30, 4, 46, 16, 14]], mood: 'bubbles', sky: ['#0a2a4a', '#1f7280'], paint: () => {
      const b = board(BLUE, (x, y) => 0.9 - y / 42 + Math.sin((x - y * 0.6) * 0.22) * 0.25);
      b.shape([[50, 42], [70, 60], [62, 66], [42, 50]], YELLOW, ball(56, 52, 12)).shape([[22, 40], [5, 50], [9, 57], [30, 50]], YELLOW, ball(16, 48, 12)).oval(67, 26, 8.5, 7, YELLOW).line(56, 32, 64, 28, 4, YELLOW)
        .oval(38, 36, 25, 18, BROWN).oval(38, 34.5, 23, 16, GREEN);
      [[38, 34], [25, 35], [51, 35], [31, 24], [45, 24], [31, 45], [45, 45]].forEach(([x, y]) => b.oval(x, y, 5, 4, ORANGE));
      b.oval(70, 24, 1.8, 1.8, BLUE, () => -1).oval(72, 10, 2, 2, CREAM).oval(76, 4, 1.4, 1.4, CREAM).oval(12, 14, 2, 2, CREAM);
      return b.line(8, 78, 8, 64, 1.7, PINK).line(8, 70, 15, 62, 1.5, PINK).line(8, 72, 3, 65, 1.5, PINK).line(72, 78, 72, 66, 1.7, PINK).line(72, 72, 78, 64, 1.5, PINK).line(72, 73, 66, 68, 1.5, PINK)
        .each((x, y) => y >= 72 + Math.sin(x * 0.15) * 1.5, CREAM, (x, y) => Math.sin(x * 0.4 + y * 1.4) * 0.6);
    } },
    { name: 'Castle', slots: 7, columns: 5, mix: 16, seed: 4, hidden: 0.12, roped: 0.12, ice: [[24, 52, 32, 64, 4], [48, 52, 56, 64, 7]], mood: 'stars', sky: ['#1c2a55', '#6a6fa0'], paint: () => {
      const bricks = (x, y) => (y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 4) % 8 === 0 ? -0.8 : 0.35);
      const b = board(SKY, fade(0, 64)).cloud(10, 10, 0.9).each((x, y) => y >= 64 + Math.sin(x * 0.08 + 2) * 3, GREEN, tufts);
      b.rect(31, 17, 49, 44, CREAM, bricks).each((x, y) => x >= 16 && x <= 64 && y >= (x % 8 < 4 ? 34 : 38) && y <= 69, CREAM, bricks).rect(9, 25, 22, 70, CREAM, bricks).rect(58, 25, 71, 70, CREAM, bricks)
        .shape([[15.5, 9], [25, 25.5], [6, 25.5]], RED, ball(14, 18, 10)).shape([[64.5, 9], [74, 25.5], [55, 25.5]], RED, ball(63, 18, 10)).shape([[40, 3], [52, 17.5], [28, 17.5]], PURPLE, ball(38, 12, 11))
        .rect(15, 4, 15, 9, BROWN).rect(64, 4, 64, 9, BROWN).shape([[16, 3], [23, 5.5], [16, 8]], YELLOW).shape([[65, 3], [72, 5.5], [65, 8]], YELLOW)
        .rect(34, 54, 46, 69, BROWN, x => (x % 4 === 0 ? -0.8 : 0.3)).oval(40, 54, 6.6, 6, BROWN);
      for (const [x, y] of [[15.5, 34], [64.5, 34], [15.5, 50], [64.5, 50], [40, 27]]) b.oval(x, y, 2.3, 3.6, BROWN, () => -0.8);
      return b;
    } },
    // ---- Masterpieces: 120 x 120, so 14,400 grains ----
    { name: 'Northern lights', fine: true, slots: 10, columns: 5, mix: 16, seed: 1, ice: [[6, 90, 24, 102, 4]], mood: 'snow', sky: ['#07122e', '#17465a'], paint: () => {
      const b = board(MIDNIGHT, fade(0, 80, -0.7, 0.7), 120), c = x => 24 + Math.sin(x * 0.065) * 9 + Math.sin(x * 0.16 + 1) * 3, streak = (x, y) => Math.sin(x * 0.9) * 0.45 + Math.sin(x * 0.37) * 0.35;
      [[8, 8], [22, 14], [35, 5], [52, 9], [68, 4], [84, 12], [98, 6], [112, 15], [110, 40], [14, 46], [60, 50], [90, 46]].forEach(([x, y], i) => b.oval(x, y, 1.2 + i % 2 * 0.5, 1.2 + i % 2 * 0.5, CREAM));
      b.each((x, y) => y >= c(x) - 9 && y < c(x), PURPLE, (x, y) => streak(x) + (y - c(x)) / 14 + 0.4).each((x, y) => y >= c(x) && y < c(x) + 12, TEAL, x => streak(x) + 0.35).each((x, y) => y >= c(x) + 12 && y < c(x) + 21 + Math.sin(x * 0.5) * 2, GREEN, x => streak(x) + 0.5);
      b.shape([[-1, 88], [-1, 70], [20, 50], [38, 74], [58, 44], [82, 76], [100, 54], [121, 74], [121, 88]], BLUE, (x, y) => Math.sin((x + y) * 0.5) * 0.3 + (x % 40 < 20 ? 0.4 : -0.4));
      [[20, 50], [58, 44], [100, 54]].forEach(([x, y]) => b.shape([[x, y - 1], [x + 10, y + 13], [x + 5, y + 11], [x + 1, y + 16], [x - 4, y + 10], [x - 10, y + 11]], CREAM, (a) => (a < x ? 0.8 : -0.3)));
      b.each((x, y) => y >= 86, BLUE, waves).each((x, y) => y >= 88 && y <= 103 && Math.abs(x - 62 - Math.sin(y * 0.9) * 7) < 24 - (y - 88) * 0.8 && (y + (x >> 3)) % 4 !== 0, TEAL, waves);
      b.each((x, y) => y >= 104 + Math.sin(x * 0.07 + 0.5) * 4, CREAM, (x, y) => 0.7 - (y - 100) / 16);
      const pine = (x, y, h) => { b.rect(x - 1, y - 3, x + 1, y + 2, BROWN); for (let i = 0; i < 4; i++) b.shape([[x, y - h + i * h * 0.2 - 1], [x + h * (0.13 + i * 0.075), y - h + (i + 1.7) * h * 0.2], [x - h * (0.13 + i * 0.075), y - h + (i + 1.7) * h * 0.2]], GREEN, (a) => (a < x ? 0.3 : -0.8)); };
      pine(10, 107, 38); pine(24, 109, 28); pine(108, 108, 40); pine(95, 107, 26);
      return b.rect(46, 92, 72, 108, BROWN, (x, y) => (y % 4 === 0 ? -0.9 : 0.2)).shape([[59, 78], [78, 93], [40, 93]], CREAM, ball(56, 85, 16)).rect(65, 77, 69, 86, BROWN).rect(50, 96, 56, 102, YELLOW).rect(62, 96, 68, 108, BROWN, planks);
    } },
    { name: 'Rose window', fine: true, slots: 10, columns: 5, mix: 9, seed: 2, hidden: 0.1, mood: 'motes', sky: ['#1a0f2e', '#51305e'], paint: () => {
      const b = board(MIDNIGHT, (x, y) => Math.sin(x * 0.4) * Math.sin(y * 0.4) * 0.4, 120), at = (x, y) => [Math.hypot(x - 59.5, y - 59.5), Math.atan2(y - 59.5, x - 59.5) + Math.PI];
      const glassy = (x, y) => { const [r, a] = at(x, y); return 0.55 - Math.abs(r - 30) / 60 + Math.sin(a * 24 + r * 0.3) * 0.3; };
      const ring = (r0, r1, n, turn, colours) => b.each((x, y) => {
        const [r, a] = at(x, y), u = ((a / (Math.PI * 2) * n + turn) % 1 + 1) % 1, edge = Math.min(u, 1 - u) * r * Math.PI * 2 / n;
        return r >= r0 && r <= r1 - (1 - Math.sin(u * Math.PI)) * 5 && edge > 0.9;
      }, colours[0], glassy).each((x, y) => {
        const [r, a] = at(x, y), v = ((a / (Math.PI * 2) * n + turn) % n + n) % n, u = v % 1, edge = Math.min(u, 1 - u) * r * Math.PI * 2 / n;
        return Math.floor(v) % 2 === 1 && r >= r0 && r <= r1 - (1 - Math.sin(u * Math.PI)) * 5 && edge > 0.9;
      }, colours[1], glassy);
      ring(43, 58.5, 24, 0, [PURPLE, GREEN]); ring(26, 43, 16, 0.5, [BLUE, TEAL]); ring(9, 27.5, 8, 0, [RED, YELLOW]);
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + Math.PI / 24; b.oval(59.5 + Math.cos(a) * 50, 59.5 + Math.sin(a) * 50, 2.8, 2.8, YELLOW); }
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; b.oval(59.5 + Math.cos(a) * 19, 59.5 + Math.sin(a) * 19, 2.6, 2.6, RED); }
      for (const [x, y] of [[9, 9], [110, 9], [9, 110], [110, 110]]) b.oval(x, y, 7, 7, RED).oval(x, y, 3, 3, YELLOW);
      return b.oval(59.5, 59.5, 8, 8, YELLOW).oval(59.5, 59.5, 3.4, 3.4, RED);
    } },
    { name: 'Cherry blossom', fine: true, slots: 8, columns: 5, mix: 9, seed: 4, roped: 0.1, mood: 'petals', sky: ['#2b2350', '#8d5676'], paint: () => {
      const b = board(SKY, fade(0, 84, -0.6, 0.9), 120).oval(92, 26, 15, 15, RED)
        .shape([[14, 86], [50, 42], [64, 42], [104, 86]], BLUE, (x, y) => 0.5 - (x - 40) / 50 + Math.sin(x * 0.6 + y * 0.2) * 0.25)
        .each((x, y) => y >= 42 && y <= 56 + Math.sin(x * 0.7) * 3.5 && x > 50 - (y - 42) * 0.82 && x < 64 + (y - 42) * 0.9, CREAM, (x) => 0.7 - (x - 45) / 26)
        .each((x, y) => y >= 84, TEAL, waves).each((x, y) => y >= 107 - Math.max(0, Math.abs(x - 64) - 36) * 0.3 + Math.sin(x * 0.2), GREEN, tufts);
      const arch = (x, y) => Math.hypot((x - 64) / 1.45, y - 118);
      b.each((x, y) => arch(x, y) > 23 && arch(x, y) < 28 && y < 110, RED, (x, y) => (Math.round(x / 3) % 2 ? 0.5 : -0.2)).each((x, y) => arch(x, y) > 33.5 && arch(x, y) < 35.6 && y < 104, RED, () => 0.4);
      for (let x = 24; x <= 104; x += 8) b.each((a, y) => Math.abs(a - x) < 1.1 && arch(a, y) > 27 && arch(a, y) < 36.5 && y < 107, RED, () => -0.4);
      b.line(4, 119, 12, 72, 6, BROWN, tufts).line(12, 74, 30, 40, 3.8, BROWN, tufts).line(28, 44, 62, 18, 2.4, BROWN, tufts).line(14, 66, 4, 36, 3, BROWN, tufts).line(30, 40, 28, 12, 2.2, BROWN, tufts);
      [[6, 30, 9], [16, 20, 10], [28, 9, 10], [40, 18, 9], [51, 12, 9], [63, 16, 8], [72, 10, 5.5], [30, 28, 8], [46, 29, 6.5], [4, 46, 6], [20, 40, 6], [61, 26, 5]].forEach(([x, y, r]) => b.each((a, c) => Math.hypot(a - x, c - y) <= r + Math.sin(Math.atan2(c - y, a - x) * 7) * 1.4, PINK, (a, c) => Math.sin(a * 1.3) * Math.sin(c * 1.3) * 0.7 - (c - y) / r * 0.4 + 0.2));
      [[84, 50], [76, 64], [38, 66], [52, 74], [98, 62], [30, 96], [66, 92], [90, 90]].forEach(([x, y]) => b.oval(x, y, 1.8, 1.3, PINK));
      return b;
    } },
    { name: 'Peacock', fine: true, slots: 8, columns: 5, mix: 16, seed: 2, locked: 0.06, mood: 'fireflies', sky: ['#082a2c', '#1d5a4c'], paint: () => {
      const b = board(GREEN, (x, y) => Math.sin(x * 0.25 + Math.sin(y * 0.2) * 2) * 0.35 - 0.6, 120), cx = 60, cy = 88, polar = (x, y) => [Math.hypot(x - cx, y - cy), Math.atan2(cy - y, x - cx)];
      b.each((x, y) => { const [r, a] = polar(x, y); return a > -0.12 && a < 3.26 && r < 76 + Math.cos(a * 17) * 3.5 && r > 4; }, TEAL, (x, y) => { const [r, a] = polar(x, y); return Math.cos(a * 34) * 0.55 + r / 160; });
      const eye = (r, a, k) => { const x = cx + Math.cos(a) * r, y = cy - Math.sin(a) * r; b.oval(x, y, 6.2 * k, 6.2 * k, YELLOW).oval(x, y, 4.4 * k, 4.4 * k, BLUE); };
      for (let i = 0; i < 13; i++) eye(66, 0.06 + i * 0.252, 1);
      for (let i = 0; i < 10; i++) eye(49, 0.18 + i * 0.309, 0.9);
      for (let i = 0; i < 7; i++) eye(33, 0.3 + i * 0.424, 0.78);
      b.each((x, y) => y >= 107 + Math.sin(x * 0.16) * 1.5, BROWN, (x, y) => Math.sin(x * 0.9 + y * 1.9) * 0.6);
      b.line(55, 100, 54, 109, 1.2, YELLOW).line(65, 100, 66, 109, 1.2, YELLOW);
      b.oval(60, 87, 12, 19, BLUE, (x, y) => ball(58, 84, 17)(x, y) + (Math.sin(x * 1.4) * Math.sin(y * 1.1) > 0.4 ? -0.6 : 0.2)).line(60, 76, 59, 52, 5.4, BLUE, tube(59, 6)).oval(59, 47, 7, 6.4, BLUE);
      for (const d of [-7, -2.5, 2.5, 7]) b.line(59, 42, 59 + d, 32, 0.7, BLUE).oval(59 + d, 31, 1.7, 1.7, YELLOW);
      return b.oval(62, 46, 3, 2.3, YELLOW, () => 1).oval(62.4, 46, 1.4, 1.5, BLUE, () => -1).shape([[65, 45], [73, 48.5], [65, 50.5]], YELLOW);
    } },
    { name: 'Coral reef', fine: true, slots: 10, columns: 5, mix: 5, seed: 1, hidden: 0.06, mood: 'bubbles', sky: ['#04233f', '#0f6b7d'], paint: () => {
      const b = board(BLUE, (x, y) => 0.95 - y / 62 + (Math.sin((x + y * 0.55) * 0.13) > 0.55 ? 0.45 : 0), 120);
      const branch = (x, y, a, len, w, c, n) => { const x2 = x + Math.cos(a) * len, y2 = y - Math.sin(a) * len; b.line(x, y, x2, y2, w, c, (p, q) => Math.sin(p * 1.2) * Math.sin(q * 1.2) * 0.8 + 0.1); if (n) { branch(x2, y2, a + 0.5, len * 0.74, w * 0.8, c, n - 1); branch(x2, y2, a - 0.45, len * 0.74, w * 0.8, c, n - 1); } };
      for (const [x, h, p] of [[8, 50, 0], [14, 38, 1], [106, 46, 2], [113, 34, 0.5]]) b.each((a, y) => y > 112 - h && y < 114 && Math.abs(a - x - Math.sin(y * 0.16 + p) * 3.4) < 1.9, GREEN, (a, y) => Math.sin(y * 0.5) * 0.5);
      branch(30, 112, 1.6, 15, 3.4, PINK, 4); branch(90, 112, 1.5, 14, 3.4, ORANGE, 4);
      for (const [x, h] of [[50, 26], [57, 35], [64, 29], [70, 19]]) b.line(x, 112, x, 112 - h, 3.5, PURPLE, tube(x, 4)).oval(x, 111 - h, 3.6, 2, PURPLE, () => -1);
      b.each((x, y) => y >= 105 + Math.sin(x * 0.12) * 2.4, CREAM, (x, y) => Math.sin(x * 0.4 + y * 1.1) * 0.6);
      const fish = (x, y, k, d, c, c2) => { b.shape([[x - d * 9 * k, y], [x - d * 18 * k, y - 7 * k], [x - d * 15 * k, y], [x - d * 18 * k, y + 7 * k]], c, (p) => Math.sin(p * 1.4) * 0.6).shape([[x - d * 5 * k, y - 5 * k], [x, y - 12 * k], [x + d * 5 * k, y - 5 * k]], c).oval(x, y, 12 * k, 7.6 * k, c); if (c2) b.each((p, q) => ((p - x) / (12 * k)) ** 2 + ((q - y) / (7.6 * k)) ** 2 <= 1 && (Math.abs(p - x - d * 5 * k) < 1.5 * k || Math.abs(p - x + d * 3 * k) < 1.7 * k), c2, () => 0.6); b.oval(x + d * 8.4 * k, y - 1.4 * k, 1.9 * k, 1.9 * k, CREAM).oval(x + d * 8.8 * k, y - 1.4 * k, 1 * k, 1 * k, BLUE, () => -1); };
      fish(44, 32, 1.6, 1, ORANGE, CREAM); fish(88, 52, 1.35, -1, YELLOW, null); fish(20, 58, 0.8, 1, YELLOW, null); fish(60, 60, 0.85, -1, ORANGE, CREAM);
      for (let i = 0; i < 5; i++) b.line(44, 113, 44 + Math.cos(i * 1.257 - 1.57) * 5, 113 + Math.sin(i * 1.257 - 1.57) * 5, 1.5, ORANGE);
      return b;
    } },
    { name: 'Moonlit fox', fine: true, slots: 8, columns: 5, mix: 9, seed: 1, hidden: 0.08, roped: 0.08, mood: 'fireflies', sky: ['#0b1030', '#3a3f6e'], paint: () => {
      const b = board(MIDNIGHT, fade(0, 90, -0.6, 0.9), 120);
      [[8, 12], [20, 30], [30, 8], [112, 12], [10, 52], [34, 44], [115, 60]].forEach(([x, y]) => b.oval(x, y, 1.3, 1.3, CREAM));
      b.oval(72, 42, 31, 31, CREAM, (x, y) => 0.7 - Math.hypot(x - 64, y - 34) / 42 - [[60, 30, 6], [84, 34, 5], [74, 54, 7], [90, 52, 4], [62, 48, 3.5], [78, 22, 3]].reduce((n, [a, c, r]) => n + (Math.hypot(x - a, y - c) < r ? 0.7 : 0), 0));
      b.each((x, y) => y >= 74 + Math.sin(x * 0.055 + 2) * 8, PURPLE, (x, y) => 0.6 - (y - 66) / 22).each((x, y) => y >= 90 + Math.sin(x * 0.06) * 4, TEAL, (x, y) => Math.sin(x * 1.1) * 0.45 - (y - 88) / 40 + (y % 4 ? 0 : 0.25));
      const pine = (x, y, h) => { b.rect(x - 1, y - 3, x + 1, y + 3, MIDNIGHT); for (let i = 0; i < 5; i++) b.shape([[x, y - h + i * h * 0.17 - 1], [x + h * (0.1 + i * 0.05), y - h + (i + 1.7) * h * 0.17], [x - h * (0.1 + i * 0.05), y - h + (i + 1.7) * h * 0.17]], GREEN, a => (a < x ? -0.2 : 0.5)); };
      pine(9, 98, 52); pine(24, 94, 38); pine(110, 97, 56); pine(98, 92, 34);
      b.each((x, y) => { const d = Math.hypot((x - 80) / 1.15, y - 96); return d > 9 && d < 20 && y > 80 && x > 70; }, ORANGE, (x, y) => Math.sin(Math.atan2(y - 96, x - 80) * 16) * 0.4 + 0.2).oval(84, 80, 8, 6, CREAM);
      b.shape([[46, 110], [48, 84], [56, 70], [70, 74], [80, 94], [80, 110]], ORANGE, (x, y) => 0.6 - (x - 48) / 34 + Math.sin(y * 0.9 + x * 0.3) * 0.2).oval(72, 101, 11, 10, ORANGE).oval(55, 90, 6.4, 13, CREAM, (x, y) => Math.sin(y * 0.8) * 0.4 + 0.4)
        .line(51, 96, 50, 109, 2.6, MIDNIGHT).line(60, 96, 60, 109, 2.6, MIDNIGHT).oval(72, 110, 8, 2.6, MIDNIGHT)
        .shape([[40, 58], [42, 40], [54, 53]], ORANGE).shape([[73, 58], [72, 40], [59, 53]], ORANGE).shape([[43.5, 54], [44, 46], [50, 53]], MIDNIGHT).shape([[69.5, 54], [70, 46], [63, 53]], MIDNIGHT)
        .shape([[38, 60], [48, 52], [65, 52], [75, 60], [64, 72], [56.5, 80], [49, 72]], ORANGE, (x, y) => 0.6 - Math.abs(x - 56) / 22).shape([[38, 60], [51, 66], [56.5, 79], [49, 72]], CREAM).shape([[75, 60], [62, 66], [56.5, 79], [64, 72]], CREAM)
        .oval(49.5, 62, 2.2, 1.7, MIDNIGHT, () => -1).oval(63.5, 62, 2.2, 1.7, MIDNIGHT, () => -1).oval(56.5, 77, 2.6, 2, MIDNIGHT, () => -1);
      [[20, 104], [34, 86], [94, 104], [104, 84], [36, 110], [88, 72], [14, 74], [44, 98]].forEach(([x, y]) => b.oval(x, y, 1.7, 1.7, YELLOW, () => 1));
      return b;
    } },
    // ---- The second set, added 29 December 2026 ----
    { name: 'Ladybird', slots: 5, columns: 3, mix: 16, seed: 2, mood: 'petals', sky: ['#173f3a', '#4c7a4a'], paint: () => {
      const b = board(SKY, fade(0, 70)).each((x, y) => ((x - 40) / 41) ** 2 + ((y - 66) / 14) ** 2 <= 1 || y >= 72, GREEN, (x, y) => (Math.abs(y - 66) < 1 ? 0.9 : Math.sin(x * 0.5 + Math.abs(y - 66) * 0.8) * 0.5));
      for (const x of [24, 40, 56]) b.line(x, 52, x - 4, 62, 1.3, MIDNIGHT);
      b.line(12, 38, 5, 27, 0.8, MIDNIGHT).line(16, 36, 14, 24, 0.8, MIDNIGHT).oval(5, 26, 1.8, 1.8, MIDNIGHT).oval(14, 23, 1.8, 1.8, MIDNIGHT).oval(16, 46, 10, 10, MIDNIGHT)
        .each((x, y) => y <= 56 && ((x - 44) / 29) ** 2 + ((y - 56) / 37) ** 2 <= 1, RED, ball(42, 40, 32));
      b.each((x, y) => y <= 56 && ((x - 44) / 29) ** 2 + ((y - 56) / 37) ** 2 <= 1 && Math.abs(x - 47 - (y - 40) * 0.12) < 0.8, MIDNIGHT);
      for (const [x, y, r] of [[32, 34, 4.6], [28, 48, 4], [40, 47, 3.8], [57, 32, 4.4], [56, 47, 4.2], [67, 46, 3.4]]) b.oval(x, y, r, r, MIDNIGHT, () => -0.4);
      return b.oval(12, 43, 2.7, 2.7, CREAM).oval(11.4, 43.4, 1.1, 1.1, MIDNIGHT, () => -1);
    } },
    { name: 'Watermelon', slots: 8, columns: 5, mix: 13, seed: 3, mood: 'motes', sky: ['#1b4a52', '#a3525e'], paint: () => {
      const d = (x, y) => Math.hypot(x - 40, y - 22), b = board(YELLOW, (x, y) => ((x + y) % 20 < 10 ? 0.5 : -0.3));
      b.each((x, y) => y >= 22 && d(x, y) <= 38, GREEN, (x, y) => (Math.sin(Math.atan2(y - 22, x - 40) * 26) > 0.2 ? -0.8 : 0.4)).each((x, y) => y >= 22 && d(x, y) <= 33.5, CREAM).each((x, y) => y >= 22 && d(x, y) <= 31, RED, (x, y) => 0.7 - d(x, y) / 34 + Math.sin(x * 1.9) * Math.sin(y * 1.7) * 0.25);
      for (const [x, y] of [[24, 28], [34, 30], [46, 30], [56, 28], [28, 38], [40, 39], [52, 38], [35, 47], [45, 47]]) b.oval(x, y, 1.5, 2.3, MIDNIGHT, () => -0.4);
      return b;
    } },
    { name: 'Duck', slots: 7, columns: 4, mix: 16, seed: 1, mood: 'motes', sky: ['#12414f', '#4d8a80'], paint: () => {
      const b = board(SKY, fade(0, 52)).cloud(14, 14, 1).each((x, y) => y >= 50 + Math.sin(x * 0.3), TEAL, waves);
      b.line(71, 60, 71, 24, 0.9, GREEN).line(75, 62, 76, 32, 0.9, GREEN).line(65, 60, 63, 38, 0.8, GREEN).line(71, 26, 71, 14, 2, BROWN).line(76, 34, 76, 25, 1.8, BROWN);
      return b.shape([[16, 48], [3, 32], [20, 38]], YELLOW).oval(32, 48, 22, 13.5, YELLOW).line(44, 42, 46, 28, 6, YELLOW, tube(45, 8)).oval(46, 25, 11, 10.5, YELLOW)
        .oval(28, 46, 12, 7, YELLOW, (x, y) => (y > 48 ? -0.9 : 0.2 + Math.sin(x * 0.9) * 0.3)).shape([[55, 22], [64, 27], [55, 31]], ORANGE, (x, y) => (y < 27 ? 0.6 : -0.5)).oval(50, 22, 1.8, 2.1, BROWN, () => -1)
        .each((x, y) => y >= 57 + Math.sin(x * 0.4) * 1.2, TEAL, waves).oval(66, 70, 8, 2.8, GREEN).oval(12, 73, 9, 3, GREEN);
    } },
    { name: 'Sunflower', slots: 5, columns: 4, mix: 9, seed: 1, mood: 'motes', order: '777aaa44aaaa4a3a2a4aaaaaa3aa2a3a72a3733a237', sky: ['#1f3f66', '#7f8f4a'], paint: () => {
      const at = (x, y) => [Math.hypot(x - 40, y - 30), Math.atan2(y - 30, x - 40)], b = board(SKY, fade(0, 78)).rect(38, 40, 42, 76, GREEN, tube(40, 3));
      b.shape([[40, 72], [24, 68], [10, 54], [28, 54]], GREEN, (x, y) => (y - x * 0.6 > 46 ? -0.5 : 0.5)).shape([[41, 66], [56, 64], [70, 50], [52, 50]], GREEN, (x, y) => (y + x * 0.6 > 88 ? -0.5 : 0.5));
      b.each((x, y) => { const [r, a] = at(x, y); return r <= 24 + 4.5 * Math.cos(a * 13); }, ORANGE, (x, y) => Math.cos(at(x, y)[1] * 26) * 0.5).each((x, y) => { const [r, a] = at(x, y); return r <= 21 + 5 * Math.cos(a * 13 + Math.PI); }, YELLOW, (x, y) => { const [r, a] = at(x, y); return Math.cos(a * 13 + Math.PI) * 0.5 + r / 50; });
      return b.oval(40, 30, 11.5, 11.5, BROWN, (x, y) => Math.sin(x * 1.5) * Math.sin(y * 1.5) * 0.8).each((x, y) => y >= 74 + Math.sin(x * 0.2), BROWN, tufts);
    } },
    { name: 'Sleepy moon', slots: 6, columns: 4, mix: 8, seed: 2, mood: 'stars', sky: ['#0b1030', '#3d3470'], paint: () => {
      const b = board(MIDNIGHT, fade(0, 80, -0.7, 0.7));
      for (const [x, y, r] of [[8, 12, 2], [20, 30, 1.6], [68, 14, 2.4], [72, 44, 1.8], [10, 50, 1.8], [62, 32, 1.5], [30, 6, 1.5]]) b.each((a, c) => Math.abs(a - x) + Math.abs(c - y) <= r + 0.6, CREAM, () => 1);
      b.each((x, y) => Math.hypot(x - 38, y - 38) <= 27 && Math.hypot(x - 52, y - 32) > 21, YELLOW, ball(32, 34, 27))
        .each((x, y) => Math.abs(Math.hypot(x - 28, y - 39) - 4) < 0.9 && y > 39, BROWN, () => -0.8).oval(25, 49, 3, 2.4, ORANGE);
      b.shape([[13, 28], [22, 13], [42, 10], [60, 22], [62, 30], [44, 20], [32, 24]], PURPLE, (x, y) => ((x + y) % 8 < 4 ? 0.5 : -0.4)).line(13, 29, 33, 22, 2.4, CREAM).oval(62, 32, 3.6, 3.6, CREAM);
      return b.cloud(14, 72, 2).cloud(44, 76, 2.2).cloud(70, 71, 1.7).rect(0, 75, 79, 79, CREAM);
    } },
    { name: 'Friendly whale', slots: 7, columns: 4, mix: 4, seed: 1, mood: 'bubbles', sky: ['#0d3350', '#2a7a8a'], paint: () => {
      const b = board(SKY, fade(0, 54)).oval(14, 13, 8, 8, YELLOW).cloud(60, 9, 0.8).each((x, y) => y >= 50 + Math.sin(x * 0.25) * 1.5, TEAL, waves);
      b.line(30, 26, 30, 14, 1.2, CREAM).line(30, 15, 22, 10, 1.4, CREAM).line(30, 15, 38, 10, 1.4, CREAM).oval(20, 13, 2, 2.6, CREAM).oval(40, 13, 2, 2.6, CREAM);
      b.shape([[56, 50], [66, 40], [68, 26], [74, 34], [79.5, 30], [77, 44], [66, 62], [50, 66]], BLUE, ball(64, 44, 18)).each((x, y) => ((x - 34) / 29) ** 2 + ((y - 46) / 20) ** 2 <= 1, BLUE, ball(32, 42, 26))
        .each((x, y) => ((x - 34) / 29) ** 2 + ((y - 46) / 20) ** 2 <= 1 && y > 50 + ((x - 20) / 22) ** 2 * 3, CREAM, (x, y) => (x % 5 === 0 ? -0.8 : 0.4)).oval(18, 43, 2.2, 2.4, MIDNIGHT, () => -1).oval(17.4, 42.2, 0.9, 0.9, CREAM).oval(24, 48, 2.6, 1.6, PINK);
      return b.shape([[36, 54], [50, 60], [42, 70], [34, 62]], BLUE, () => -0.4).each((x, y) => y >= 66 + Math.sin(x * 0.35) * 1.6, TEAL, waves);
    } },
    { name: 'Teapot', slots: 7, columns: 4, mix: 12, seed: 3, hidden: 0.12, mood: 'motes', sky: ['#4a2b45', '#a8646a'], paint: () => {
      const b = board(PINK, (x, y) => (x % 16 < 8 ? 0.45 : -0.15)).each((x, y) => y >= 62, BROWN, planks).oval(40, 64, 34, 4, CREAM, () => 0.5);
      b.each((x, y) => { const d = Math.hypot((x - 14) / 0.85, y - 42); return d > 8.5 && d < 13 && x < 20; }, BLUE, (x) => 0.6 - (x - 3) / 14).shape([[56, 50], [68, 42], [70, 28], [77, 27], [75, 46], [60, 58]], BLUE, (x, y) => 0.7 - (x - 58) / 16);
      b.oval(38, 43, 24, 20.5, BLUE, ball(36, 40, 23)).each((x, y) => ((x - 38) / 14) ** 2 + ((y - 26) / 8) ** 2 <= 1 && y <= 25, BLUE, ball(36, 22, 13)).oval(38, 15.5, 3.6, 3.4, YELLOW).rect(24, 25, 52, 26, YELLOW, tube(38, 14)).rect(27, 61, 49, 63, YELLOW, tube(38, 11));
      for (const [x, y] of [[38, 43], [24, 40], [52, 40], [30, 54], [46, 54], [31, 32], [45, 32]]) { for (let i = 0; i < 5; i++) b.oval(x + Math.cos(i * 1.257) * 2.3, y + Math.sin(i * 1.257) * 2.3, 1.7, 1.7, CREAM); b.oval(x, y, 1.2, 1.2, RED); }
      return b.line(73, 22, 71, 16, 1.2, CREAM).line(71, 16, 74, 10, 1.2, CREAM).line(74, 10, 72, 4, 1, CREAM);
    } },
    { name: 'Penguin', slots: 8, columns: 4, mix: 7, seed: 1, ice: [[4, 44, 16, 56, 6]], mood: 'snow', order: '88888588c8882c58a881cac5a8aaaaa1caa5aaac8a', sky: ['#0e2c4c', '#4f8fa6'], paint: () => {
      const b = board(SKY, fade(0, 56)).shape([[-1, 56], [-1, 36], [12, 28], [24, 44], [30, 56]], BLUE, (x, y) => (x + y > 48 ? -0.3 : 0.7)).shape([[52, 56], [64, 34], [76, 40], [81, 56]], BLUE, (x) => (x > 64 ? -0.4 : 0.6)).each((x, y) => y >= 56 + Math.sin(x * 0.12) * 2, CREAM, (x, y) => 0.7 - (y - 54) / 26);
      b.line(22, 40, 14, 56, 3.4, MIDNIGHT).line(58, 40, 66, 56, 3.4, MIDNIGHT).oval(40, 44, 20, 27, MIDNIGHT, ball(38, 40, 25)).oval(40, 20, 13.5, 13, MIDNIGHT, ball(38, 18, 13))
        .oval(40, 50, 13.5, 20, CREAM).oval(35, 21, 6.4, 7, CREAM).oval(45, 21, 6.4, 7, CREAM).oval(36, 20, 1.8, 2.2, MIDNIGHT, () => -1).oval(44, 20, 1.8, 2.2, MIDNIGHT, () => -1).shape([[35.5, 24], [44.5, 24], [40, 30]], ORANGE, (x) => (x < 40 ? 0.7 : -0.3));
      return b.oval(40, 33.5, 15, 3.4, RED, x => (x % 6 < 3 ? -0.6 : 0.5)).rect(47, 34, 53, 50, RED, (x, y) => (y % 6 < 3 ? -0.6 : 0.5)).oval(31, 71, 7, 3, ORANGE).oval(49, 71, 7, 3, ORANGE);
    } },
    { name: 'Cupcake', slots: 7, columns: 4, mix: 9, seed: 1, hidden: 0.15, mood: 'motes', order: '8886686bbb66bb9666b9666a6b966966969669664937196', sky: ['#3a2358', '#9a5a86'], paint: () => {
      const b = board(PURPLE, (x, y) => (Math.hypot(x % 16 - 8, y % 16 - 8) < 2.4 ? 0.9 : -0.3)).each((x, y) => y >= 70, CREAM, () => 0.4);
      b.each((x, y) => y >= 46 && y <= 75 && Math.abs(x - 40) <= 23 - (y - 46) * 0.25, TEAL, (x, y) => Math.sin((x - 40) / (23 - (y - 46) * 0.25) * 22) * 0.8);
      for (const [y, w, h] of [[42, 27, 8.5], [32, 22, 8], [23, 16, 7.4], [15, 9.5, 6.4]]) b.oval(40, y, w, h, PINK, (x, q) => 0.6 - (q - y + h) / h * 0.75 + Math.sin(x * 0.45 + q * 0.6) * 0.25);
      [[24, 40], [32, 44], [44, 41], [54, 44], [58, 38], [30, 31], [41, 33], [50, 30], [34, 22], [46, 22], [20, 44]].forEach(([x, y], i) => b.line(x, y, x + 2.4, y + (i % 2 ? 1.6 : -1.6), 0.9, [YELLOW, SKY, GREEN][i % 3], () => 0.6));
      return b.oval(40, 8, 5, 5, RED).line(40, 4, 45, 0, 0.8, BROWN);
    } },
    { name: 'Bumblebee', slots: 7, columns: 4, mix: 7, seed: 1, roped: 0.12, mood: 'petals', order: '444a6a44a9a3a9a67a3aaa73aaaa78a93a8aaaac78a', sky: ['#1d4660', '#6c8f4e'], paint: () => {
      const b = board(SKY, fade(0, 74)), inside = (x, y) => ((x - 36) / 21) ** 2 + ((y - 34) / 15) ** 2 <= 1;
      b.each(lawn(70), GREEN, tufts).line(62, 72, 62, 56, 1.4, GREEN).line(16, 74, 14, 62, 1.2, GREEN);
      for (const [x, y, k, c] of [[62, 54, 1.25, PINK], [14, 60, 0.95, PURPLE]]) { for (let i = 0; i < 6; i++) b.oval(x + Math.cos(i * 1.047) * 7 * k, y + Math.sin(i * 1.047) * 7 * k, 4.6 * k, 4.6 * k, c); b.oval(x, y, 4.2 * k, 4.2 * k, YELLOW); }
      b.shape([[34, 24], [22, 4], [36, 2], [44, 12], [42, 24]], CREAM, (x, y) => Math.sin(x * 0.8 + y * 0.4) * 0.4 + 0.3).shape([[38, 24], [50, 4], [60, 8], [56, 20], [44, 26]], CREAM, (x, y) => Math.sin(x * 0.8 - y * 0.4) * 0.4 + 0.3);
      b.shape([[17, 30], [8, 34], [17, 38]], BROWN).each(inside, YELLOW, ball(34, 31, 18)).each((x, y) => inside(x, y) && Math.floor((x - 14 + ((y - 34) / 9) ** 2) / 6) % 2 === 1 && x < 46, BROWN, ball(34, 31, 18)).oval(55, 33, 9, 9, BROWN);
      return b.oval(58, 31, 2.8, 3.2, CREAM).oval(58.8, 31.4, 1.2, 1.5, MIDNIGHT, () => -1).line(58, 25, 63, 17, 0.8, BROWN).line(54, 25, 55, 16, 0.8, BROWN).oval(63, 16, 1.7, 1.7, BROWN).oval(55, 15, 1.7, 1.7, BROWN);
    } },
    { name: 'Campervan', slots: 9, columns: 5, mix: 2, seed: 1, mood: 'motes', sky: ['#17405c', '#c0805a'], paint: () => {
      const b = board(SKY, fade(0, 50)).oval(66, 12, 8, 8, YELLOW).each((x, y) => y >= 42 && y < 56, BLUE, waves).each((x, y) => y >= 55 + Math.sin(x * 0.15) * 1.6, YELLOW, (x, y) => Math.sin(x * 0.4 + y * 1.3) * 0.5);
      b.each((x, y) => ((x - 38) / 28) ** 2 + ((y - 16.5) / 2.8) ** 2 <= 1, ORANGE, (x, y) => (y === 16 ? 0.9 : -0.2)).rect(22, 18, 24, 22, MIDNIGHT).rect(52, 18, 54, 22, MIDNIGHT);
      b.each((x, y) => y >= 21 && y <= 44 && x >= 9 - (y > 26 ? 0 : (y - 26) * 0.7) && x <= 66 + (y - 21) * 0.32, CREAM, fade(20, 44, 0.8, 0)).each((x, y) => y >= 41 && y <= 62 && x >= 8 && x <= 74, RED, (x, y) => 0.7 - (y - 41) / 16);
      for (const [a, c] of [[14, 26], [30, 42], [46, 56]]) b.rect(a, 26, c, 37, BLUE, (x, y) => ((x - y + 80) % 14 < 4 ? 0.9 : -0.2)); b.shape([[60, 26], [66, 26], [70, 38], [60, 38]], BLUE, () => 0.3);
      b.rect(8, 40, 74, 41, CREAM).rect(44, 42, 44, 60, MIDNIGHT).oval(70, 49, 2.8, 2.8, YELLOW).rect(47, 46, 50, 47, CREAM).rect(6, 60, 76, 62, CREAM, () => -0.4);
      for (const x of [22, 59]) b.oval(x, 63, 8, 8, MIDNIGHT).oval(x, 63, 4, 4, CREAM);
      return b.shape([[4, 8], [9, 5], [14, 8], [9, 7]], CREAM).shape([[20, 5], [24, 3], [28, 5], [24, 4.4]], CREAM);
    } },
    { name: 'Frog', slots: 8, columns: 4, mix: 2, seed: 2, mood: 'fireflies', sky: ['#0c3440', '#2f6a5a'], paint: () => {
      const b = board(BLUE, waves);
      for (const [x, y, rx, ry] of [[12, 12, 11, 5], [68, 18, 12, 5.4], [40, 64, 36, 11]]) b.each((p, q) => ((p - x) / rx) ** 2 + ((q - y) / ry) ** 2 <= 1 && !(q > y && Math.abs(p - x - rx * 0.55) < (q - y) * 0.6), y > 50 ? TEAL : GREEN, (p, q) => Math.sin(Math.atan2(q - y, p - x) * 14) * 0.5);
      for (const [x, y, k] of [[68, 13, 0.8], [11, 7, 0.6]]) for (let i = 0; i < 5; i++) b.oval(x + (i - 2) * 3.4 * k, y - (2 - Math.abs(i - 2)) * 1.8 * k, 2.4 * k, 4.6 * k, PINK);
      b.oval(18, 56, 12, 9, GREEN).oval(62, 56, 12, 9, GREEN).oval(40, 48, 22, 18, GREEN, ball(38, 42, 21)).oval(40, 54, 13, 11, YELLOW, ball(38, 50, 14)).oval(40, 34, 21, 13, GREEN, ball(38, 31, 19)).oval(27, 22, 7.6, 7.6, GREEN).oval(53, 22, 7.6, 7.6, GREEN);
      for (const x of [27, 53]) b.oval(x, 21.5, 5, 5, CREAM).oval(x, 21.5, 2.2, 3, MIDNIGHT, () => -1);
      b.each((x, y) => Math.abs(y - 38 - Math.sqrt(Math.max(0, 1 - ((x - 40) / 15) ** 2)) * 4) < 0.9 && Math.abs(x - 40) < 14, MIDNIGHT).oval(24, 38, 3, 2, YELLOW).oval(56, 38, 3, 2, YELLOW);
      for (const x of [26, 54]) b.line(x, 54, x, 65, 3, GREEN, tube(x, 3)).oval(x, 67, 6, 2.6, GREEN);
      return b;
    } },
    { name: 'Windmill', slots: 8, columns: 5, mix: 12, seed: 3, roped: 0.12, mood: 'petals', sky: ['#20446c', '#8a6a7c'], paint: () => {
      const b = board(SKY, fade(0, 58)).cloud(12, 12, 1).cloud(68, 22, 0.9).each((x, y) => y >= 58, GREEN, tufts);
      b.each((x, y) => y >= 26 && y <= 62 && Math.abs(x - 40) <= 7 + (y - 26) * 0.19, CREAM, (x, y) => tube(40, 12)(x) + (y % 9 === 0 ? -0.5 : 0)).each((x, y) => y <= 26 && ((x - 40) / 8.6) ** 2 + ((y - 26) / 9) ** 2 <= 1, RED).rect(36, 52, 44, 62, BROWN, planks).rect(37, 38, 43, 43, BLUE);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.55, c = Math.cos(a), s = Math.sin(a);
        b.each((x, y) => { const u = (x - 40) * c + (y - 24) * s, v = -(x - 40) * s + (y - 24) * c; return u > 6 && u < 30 && v > 0 && v < 6.6; }, ORANGE, (x, y) => { const u = (x - 40) * c + (y - 24) * s, v = -(x - 40) * s + (y - 24) * c; return Math.floor(u) % 5 === 0 || Math.floor(v) === 3 ? -0.9 : 0.6; }).line(40, 24, 40 + c * 31, 24 + s * 31, 0.9, BROWN);
      }
      b.oval(40, 24, 2.6, 2.6, BROWN);
      [[65, RED], [70.5, YELLOW], [76, PINK]].forEach(([y, c], r) => { for (let x = 3 + r * 2; x < 80; x += 6) b.oval(x, y, 2.2, 2.4, c); });
      return b;
    } },
    { name: 'Robin', slots: 7, columns: 5, mix: 9, seed: 1, hidden: 0.12, ice: [[60, 6, 74, 18, 10]], mood: 'snow', order: '55475515878757557587555575555555515575218c751', sky: ['#142a4c', '#5a7fa0'], paint: () => {
      const b = board(BLUE, fade(0, 80, -0.6, 0.8));
      [[8, 8], [22, 16], [66, 10], [72, 30], [10, 36], [6, 56], [70, 48], [48, 5], [18, 72], [40, 76], [62, 74]].forEach(([x, y]) => b.oval(x, y, 1.8, 1.8, CREAM));
      b.line(-2, 66, 82, 60, 3.6, BROWN, planks).line(60, 61, 74, 46, 1.8, BROWN).each((x, y) => y >= 57 - (x * 0.07) + 4 && y <= 61 - x * 0.07 + Math.sin(x * 0.5) * 1.2 + 3, CREAM);
      b.shape([[24, 48], [4, 54], [6, 60], [28, 54]], BROWN, (x, y) => (y % 3 ? 0.2 : -0.8)).oval(38, 42, 19, 17.5, BROWN, ball(34, 38, 18)).oval(46, 25, 13, 12.5, BROWN, ball(43, 22, 13));
      b.oval(46, 47, 12, 12, CREAM).oval(49, 36, 11.5, 11.5, RED, ball(47, 33, 11)).oval(52, 27, 7.6, 8, RED).oval(28, 43, 11, 8.6, BROWN, (x, y) => ((x + y) % 5 < 2 ? -0.9 : 0.1)).shape([[58, 23], [67, 26.5], [58, 29]], ORANGE).oval(51.5, 21.5, 2.1, 2.3, MIDNIGHT, () => -1).oval(51, 20.8, 0.8, 0.8, CREAM);
      b.line(38, 57, 37, 64, 0.9, ORANGE).line(46, 57, 47, 63, 0.9, ORANGE);
      for (const [x, y] of [[66, 66], [76, 64], [14, 70]]) b.shape([[x, y], [x - 7, y - 3], [x - 5, y + 3], [x - 9, y + 6], [x - 1, y + 6]], GREEN).shape([[x, y], [x + 6, y + 1], [x + 4, y + 6], [x + 7, y + 10], [x - 1, y + 6]], GREEN, () => -0.4).oval(x, y + 1, 2, 2, RED).oval(x - 2, y + 4, 2, 2, RED);
      return b;
    } },
    { name: 'Cool pineapple', slots: 7, columns: 5, mix: 16, seed: 1, hidden: 0.12, locked: 0.08, mood: 'motes', sky: ['#0f4750', '#c77f4e'], paint: () => {
      const b = board(TEAL, (x, y) => Math.sin(Math.atan2(y - 48, x - 40) * 16) > 0 ? 0.5 : -0.3).each((x, y) => y >= 70 + Math.sin(x * 0.14) * 1.5, CREAM, (x, y) => Math.sin(x * 0.5 + y * 1.2) * 0.5);
      for (const [d, h, w] of [[-20, 12, 5], [20, 12, 5], [-13, 5, 5], [13, 5, 5], [-6, 1, 5], [6, 1, 5], [0, 0, 5]]) b.shape([[40 - w, 28], [40 + d, h], [40 + w, 28]], GREEN, (x) => (x < 40 + d * 0.6 ? 0.6 : -0.4));
      b.oval(40, 49, 19, 25, ORANGE, ball(37, 44, 24)).each((x, y) => ((x - 40) / 19) ** 2 + ((y - 49) / 25) ** 2 <= 1 && (x + y) % 8 > 1 && (x - y + 80) % 8 > 1, YELLOW, ball(37, 44, 24));
      b.each((x, y) => y >= 40 && y <= 42 && x >= 20 && x <= 60, MIDNIGHT).each((x, y) => (((x - 31) / 8) ** 2 + ((y - 45) / 6.6) ** 2 <= 1 || ((x - 49) / 8) ** 2 + ((y - 45) / 6.6) ** 2 <= 1) && y >= 41, MIDNIGHT, (x, y) => ((x - y + 80) % 18 < 4 ? 1 : -0.6));
      return b.each((x, y) => ((x - 40) / 9) ** 2 + ((y - 56) / 6.5) ** 2 <= 1 && y >= 56, RED).rect(34, 56, 46, 57, CREAM).oval(12, 72, 4, 3, PINK).oval(68, 74, 4, 3, PINK).oval(66, 12, 7, 7, YELLOW);
    } },
    { name: 'Flamingo', slots: 8, columns: 5, mix: 12, seed: 4, roped: 0.1, mood: 'fireflies', sky: ['#4a1f4a', '#c4654e'], paint: () => {
      const b = board(ORANGE, fade(0, 54)).oval(20, 40, 14, 14, YELLOW).each((x, y) => y >= 52, PURPLE, waves).each((x, y) => y >= 54 && Math.abs(x - 20) < 13 - (y - 54) * 0.5 && y % 4 < 2, YELLOW);
      for (const [x, h] of [[72, 40], [76, 30], [67, 26], [4, 24]]) b.line(x, 72, x + 1, 72 - h, 1.1, GREEN).oval(x + 1, 71 - h, 1.8, 4.4, BROWN);
      b.line(43, 50, 43, 74, 1.1, PINK).line(50, 50, 51, 60, 1.1, PINK).line(51, 60, 44, 63, 1.1, PINK).line(43, 74, 38, 75, 1, PINK);
      b.oval(48, 42, 17, 11, PINK, ball(45, 38, 15)).shape([[60, 38], [74, 46], [60, 50]], PINK, (x, y) => (y % 3 ? 0.3 : -0.8)).oval(51, 42, 11, 6.6, RED, (x, y) => ((x + y * 2) % 6 < 2 ? -0.8 : 0.4));
      b.line(34, 40, 29, 30, 2.8, PINK).line(29, 30, 38, 20, 2.7, PINK).line(38, 20, 36, 11, 2.6, PINK).oval(32, 10, 5.8, 5, PINK).shape([[27, 8], [19, 13], [19, 20], [24, 16], [29, 14]], CREAM).shape([[21, 14], [18.5, 21], [24, 16.5]], BROWN).oval(31, 9, 1.3, 1.3, PURPLE, () => -1);
      return b.oval(12, 72, 9, 3, GREEN).oval(62, 75, 10, 3, GREEN);
    } },
    { name: 'Steam train', slots: 8, columns: 5, mix: 16, seed: 4, hidden: 0.1, locked: 0.1, mood: 'motes', sky: ['#1c3a5a', '#7a8a72'], paint: () => {
      const b = board(SKY, fade(0, 52)).each((x, y) => y >= 44 + Math.sin(x * 0.09) * 6, TEAL, (x, y) => 0.6 - (y - 40) / 30).each((x, y) => y >= 66, GREEN, tufts);
      for (const [x, y, r] of [[60, 13, 5], [52, 9, 6], [42, 8, 6.6], [30, 7, 6], [18, 8, 5], [9, 7, 3.6]]) b.oval(x, y, r, r * 0.85, CREAM);
      b.rect(0, 67, 79, 68, BROWN, () => 0.5); for (let x = 1; x < 80; x += 7) b.rect(x, 69, x + 3, 71, BROWN);
      b.rect(6, 22, 28, 26, RED, tube(17, 13)).rect(8, 27, 26, 58, GREEN, tube(17, 14)).rect(12, 30, 22, 41, YELLOW, (x, y) => 0.8 - (y - 30) / 14).rect(26, 34, 66, 54, GREEN, fade(34, 54, 0.9, -0.8)).oval(66, 44, 4, 10.4, MIDNIGHT);
      for (const x of [36, 48, 60]) b.rect(x, 34, x + 1, 54, YELLOW);
      b.each((x, y) => y >= 18 && y <= 34 && Math.abs(x - 58) <= (y < 22 ? 5 : 3), MIDNIGHT, tube(58, 4)).each((x, y) => y >= 27 && y <= 34 && ((x - 42) / 5) ** 2 + ((y - 34) / 7) ** 2 <= 1, YELLOW).rect(6, 55, 72, 58, RED, () => 0.3).shape([[68, 56], [79, 66], [68, 66]], RED, (x) => (x % 3 ? 0.4 : -0.7)).oval(71, 37, 3, 3, YELLOW);
      for (const [x, r] of [[17, 7.6], [35, 7.6], [52, 5.4], [64, 5.4]]) b.oval(x, 66.5 - r, r, r, MIDNIGHT).oval(x, 66.5 - r, r - 2, r - 2, RED, (p, q) => Math.cos(Math.atan2(q - 66.5 + r, p - x) * 6) * 0.8).oval(x, 66.5 - r, 1.5, 1.5, YELLOW);
      return b.rect(17, 60, 52, 61, CREAM);
    } },
    { name: 'Jellyfish', slots: 8, columns: 5, mix: 8, seed: 1, hidden: 0.12, locked: 0.08, mood: 'bubbles', sky: ['#0a1238', '#2b3f86'], paint: () => {
      const b = board(MIDNIGHT, (x, y) => 0.8 - y / 48 + (Math.sin((x + y * 0.5) * 0.18) > 0.6 ? 0.4 : 0));
      const jelly = (x, y, r, c, c2, len, p) => {
        for (let i = -2; i <= 2; i++) b.each((a, q) => q > y && q < y + len - Math.abs(i) * 4 && Math.abs(a - x - i * r * 0.38 - Math.sin(q * 0.22 + i + p) * 2.6) < r * 0.09 + 0.5, i % 2 ? c2 : c, (a, q) => Math.sin(q * 0.8) * 0.4 + 0.3);
        b.each((a, q) => q <= y + Math.sin((a - x) / r * 11) * 1.6 && ((a - x) / r) ** 2 + ((q - y) / (r * 0.95)) ** 2 <= 1, c, ball(x - 2, y - r * 0.4, r)).each((a, q) => q <= y - r * 0.12 && ((a - x) / (r * 0.6)) ** 2 + ((q - y) / (r * 0.62)) ** 2 <= 1, c2, ball(x - 2, y - r * 0.3, r * 0.7));
      };
      jelly(28, 30, 20, PINK, PURPLE, 42, 0); jelly(62, 44, 13, ORANGE, YELLOW, 30, 2); jelly(63, 12, 8, TEAL, SKY, 16, 1);
      [[8, 12], [46, 8], [48, 60], [8, 60], [74, 30], [42, 72], [10, 44]].forEach(([x, y], i) => b.oval(x, y, 1.6 + i % 2, 1.6 + i % 2, CREAM));
      return b.each((x, y) => y >= 74 + Math.sin(x * 0.2) * 1.6, BLUE, (x, y) => Math.sin(x * 0.7 + y) * 0.6);
    } },
    { name: 'Beach huts', fine: true, slots: 11, columns: 5, mix: 9, seed: 1, mood: 'motes', sky: ['#174a6a', '#d09a6a'], paint: () => {
      const b = board(SKY, fade(0, 60), 120).cloud(22, 16, 1.5).cloud(94, 12, 1.2).oval(60, 14, 9, 9, YELLOW).each((x, y) => y >= 46 && y < 62, BLUE, waves).each((x, y) => y >= 60 + Math.sin(x * 0.08) * 1.5, YELLOW, (x, y) => Math.sin(x * 0.3 + y * 0.9) * 0.45 - (y - 60) / 120);
      [[RED, CREAM, CREAM], [BLUE, CREAM, CREAM], [PINK, CREAM, CREAM], [BLUE, CREAM, CREAM], [RED, CREAM, CREAM]].forEach(([wall, door, roof], i) => {
        const x = 12 + i * 24;
        b.rect(x - 8, 92, x - 6, 98, BROWN).rect(x + 6, 92, x + 8, 98, BROWN).rect(x - 10, 54, x + 9, 92, wall, (a) => (a % 4 === 0 ? -0.8 : 0.4)).shape([[x - 0.5, 36], [x + 10, 55], [x - 11, 55]], wall, (a) => (a % 4 === 0 ? -0.8 : 0.4))
          .line(x - 0.5, 36, x - 12, 56, 1.7, roof, () => 0.3).line(x - 0.5, 36, x + 11, 56, 1.7, roof, () => -0.3).rect(x - 5, 64, x + 4, 92, door, (a) => (a === x ? -0.9 : 0.3)).rect(x - 3, 68, x - 2, 74, BROWN).rect(x + 1, 68, x + 2, 74, BROWN).rect(x - 6, 92, x + 5, 94, BROWN).rect(x - 7, 95, x + 6, 97, BROWN).oval(x - 0.5, 50, 2.6, 2.6, door);
      });
      b.shape([[22, 104], [36, 104], [33, 117], [25, 117]], RED, tube(29, 7)).each((x, y) => Math.abs(Math.hypot(x - 29, y - 104) - 6.5) < 0.8 && y < 104, CREAM).line(44, 116, 52, 103, 1, BROWN).shape([[40, 113], [46, 117], [42, 119.5], [38, 118]], BLUE);
      for (let i = 0; i < 5; i++) b.line(86, 110, 86 + Math.cos(i * 1.257 - 1.57) * 6, 110 + Math.sin(i * 1.257 - 1.57) * 6, 1.8, RED);
      return b.oval(68, 112, 3, 2.2, CREAM).oval(106, 114, 3.4, 2.4, PINK);
    } },
    { name: 'Autumn lake', fine: true, slots: 10, columns: 5, mix: 16, seed: 1, mood: 'petals', sky: ['#3c1f3c', '#b3603c'], paint: () => {
      const b = board(YELLOW, fade(0, 56, 0.9, -0.6), 120).oval(78, 30, 11, 11, CREAM);
      b.shape([[-1, 62], [-1, 40], [18, 24], [36, 44], [52, 30], [74, 52], [98, 28], [121, 48], [121, 62]], PURPLE, (x, y) => Math.sin((x - y) * 0.35) * 0.35 + 0.1).each((x, y) => y >= 60, BLUE, (x, y) => waves(x, y) * 0.8);
      b.each((x, y) => y >= 62 && y < 88 && Math.abs(x - 78 - Math.sin(y * 1.1) * 3) < 9 && y % 4 < 2, YELLOW);
      const tree = (x, y, r, c) => { b.line(x, y, x, y - r * 1.6, r * 0.13 + 0.5, BROWN); for (const [dx, dy, k] of [[0, -2.2, 0.8], [-0.6, -1.6, 0.75], [0.6, -1.6, 0.75], [0, -1.3, 0.8]]) b.oval(x + dx * r, y + dy * r, r * k, r * k, c, (p, q) => ball(x + dx * r, y + dy * r, r)(p, q) * 0.7 + Math.sin(p * 1.4) * Math.sin(q * 1.3) * 0.5); };
      [[8, 64, 7, RED], [22, 63, 6, ORANGE], [34, 63, 5, RED], [46, 62, 4.4, ORANGE], [112, 64, 7, ORANGE], [100, 63, 6, RED], [60, 62, 4, ORANGE]].forEach(t => tree(...t));
      for (const [x, w, c] of [[8, 7, RED], [22, 6, ORANGE], [112, 7, ORANGE], [100, 6, RED]]) b.each((p, q) => q > 65 && q < 82 && q % 3 && Math.abs(p - x - Math.sin(q) * 1.5) < w * (1 - (q - 65) / 20), c, () => -0.5);
      b.each((x, y) => y >= 100 + Math.sin(x * 0.07 + 3) * 6, GREEN, tufts); tree(14, 112, 17, ORANGE); tree(108, 114, 15, RED);
      b.shape([[52, 86], [86, 86], [80, 93], [58, 93]], BROWN, planks).line(74, 78, 88, 92, 0.8, BROWN).oval(68, 76, 3.2, 3.4, CREAM).shape([[62, 87], [65, 79], [72, 79], [74, 87]], RED).shape([[63, 74], [73, 74], [70, 70], [66, 70]], BROWN);
      [[40, 108], [56, 114], [72, 110], [86, 116], [34, 116], [64, 106]].forEach(([x, y], i) => b.oval(x, y, 2, 1.4, [RED, ORANGE, YELLOW][i % 3]));
      return b;
    } },
    { name: 'Big wave', fine: true, slots: 9, columns: 5, mix: 16, seed: 2, hidden: 0.06, locked: 0.06, mood: 'bubbles', sky: ['#0c2548', '#b86a5a'], paint: () => {
      const cx = 74, cy = 58, b = board(PINK, fade(0, 90, -0.4, 0.8), 120).oval(94, 54, 13, 13, RED);
      const turn = (x, y) => (Math.atan2(y - cy, x - cx) + Math.PI) / (Math.PI * 0.94); // 0 at the left, 1 at the tip of the curl
      const curl = (x, y) => { const d = Math.hypot(x - cx, y - cy), t = turn(x, y); return y < cy && t >= 0 && t <= 1 && d <= 50 - t * 6 && d >= 24 + t * 18; };
      const base = (x, y) => y >= cy && ((x < 84 && x > 24 - (y - cy) * 0.9 && ((x - 84) / 34) ** 2 + ((y - cy) / 36) ** 2 > 1) || y >= 94 + Math.sin(x * 0.12) * 3);
      const ribs = (x, y) => Math.hypot(x - cx - 6, y - cy) + (y > cy ? (y - cy) * 0.25 : 0);
      b.each((x, y) => curl(x, y) || base(x, y), BLUE, (x, y) => 0.8 - (ribs(x, y) - 24) / 26).each((x, y) => (curl(x, y) || base(x, y)) && ribs(x, y) % 9 < 3, MIDNIGHT, () => 0.4).each((x, y) => (curl(x, y) || base(x, y)) && ribs(x, y) % 9 >= 3 && ribs(x, y) % 9 < 4.6, TEAL, () => 0.7);
      for (let i = 0; i <= 26; i++) { const t = i / 26, a = -Math.PI + t * Math.PI * 0.94, r = 50 - t * 6; b.oval(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.4 + t * 2.6 + (i % 3), 3.2 + t * 2.4 + (i % 2), CREAM); }
      for (const [x, y, r] of [[112, 64, 3], [106, 68, 2.6], [116, 72, 2], [100, 63, 2.4], [110, 78, 1.6], [102, 74, 1.5]]) b.oval(x, y, r, r, CREAM);
      b.shape([[78, 86], [112, 80], [106, 92], [86, 95]], BROWN, planks).line(94, 84, 91, 66, 0.9, BROWN).shape([[92, 66], [106, 79], [95, 82]], YELLOW, (x) => (x % 4 ? 0.4 : -0.5));
      return b.each((x, y) => y >= 95 + Math.sin(x * 0.16) * 3, TEAL, waves).each((x, y) => y >= 95 && Math.abs(y - 97 - Math.sin(x * 0.16) * 3) < 1.6, CREAM).each((x, y) => y >= 108 + Math.sin(x * 0.11 + 2) * 3, BLUE, waves);
    } },
    { name: 'Planets', fine: true, slots: 11, columns: 5, mix: 4, seed: 4, hidden: 0.08, mood: 'stars', sky: ['#080a26', '#38245e'], paint: () => {
      const b = board(MIDNIGHT, (x, y) => Math.sin(x * 0.07 + y * 0.04) * 0.5 - 0.3, 120).each((x, y) => Math.abs(y - 92 + x * 0.55 + Math.sin(x * 0.12) * 7) < 9 + Math.sin(x * 0.21) * 4, PURPLE, (x, y) => Math.sin(x * 0.5) * Math.sin(y * 0.5) * 0.6);
      [[8, 8], [24, 20], [44, 6], [66, 12], [112, 10], [104, 34], [6, 50], [112, 62], [70, 108], [90, 112], [6, 112], [48, 100], [88, 78]].forEach(([x, y], i) => b.each((p, q) => Math.abs(p - x) + Math.abs(q - y) <= 1.6 + i % 3 * 0.7, CREAM, () => 1));
      const tilt = (x, y) => { const p = x - 54, q = y - 56; return [p * 0.94 - q * 0.34, p * 0.34 + q * 0.94]; }, ring = (x, y) => { const [u, v] = tilt(x, y); return Math.hypot(u / 46, v / 11); };
      const inRing = (x, y) => ring(x, y) <= 1 && ring(x, y) >= 0.68, colour = (test, c, lo, hi) => b.each((x, y) => test(x, y) && ring(x, y) >= lo && ring(x, y) < hi, c, () => 0.4);
      const bands = [ORANGE, YELLOW, ORANGE, CREAM, ORANGE, YELLOW, BROWN];
      colour(inRing, PINK, 0.68, 0.86); colour(inRing, YELLOW, 0.86, 1.01);
      bands.forEach((c, i) => b.each((x, y) => Math.hypot(x - 54, y - 56) <= 27 && Math.min(6, Math.max(0, Math.floor((tilt(x, y)[1] + 27) / 7.8))) === i, c, ball(50, 52, 27)));
      const front = (x, y) => inRing(x, y) && tilt(x, y)[1] > 0; colour(front, PINK, 0.68, 0.86); colour(front, YELLOW, 0.86, 1.01);
      b.oval(95, 95, 15, 15, BLUE).each((x, y) => Math.hypot(x - 95, y - 95) <= 15 && Math.sin(x * 0.33) + Math.sin(y * 0.4 + x * 0.1) > 0.75, GREEN, ball(93, 92, 15)).oval(92, 24, 9, 9, RED).oval(89, 22, 2, 2, RED, () => -1).oval(95, 27, 1.7, 1.7, RED, () => -1).oval(20, 100, 11, 11, TEAL, (x, y) => ball(18, 98, 11)(x, y) + (y % 5 < 2 ? -0.5 : 0.2)).oval(16, 28, 5, 5, CREAM);
      return b.shape([[38, 17], [10, 5], [37, 13]], SKY).oval(39, 15.5, 3, 3, CREAM);
    } },
    { name: 'Toucan', fine: true, slots: 11, columns: 5, mix: 9, seed: 1, hidden: 0.06, roped: 0.06, mood: 'fireflies', sky: ['#07302c', '#2f6e4a'], paint: () => {
      const b = board(GREEN, (x, y) => Math.sin(x * 0.12 + Math.sin(y * 0.1) * 2) * 0.4 - 0.5, 120);
      const leaf = (x, y, a, len, c) => { const p = Math.cos(a), q = Math.sin(a); b.each((m, n) => { const u = (m - x) * p + (n - y) * q, v = Math.abs(-(m - x) * q + (n - y) * p); return u > 0 && u < len && v < Math.sin(u / len * Math.PI) * len * 0.22; }, c, (m, n) => { const u = (m - x) * p + (n - y) * q, v = -(m - x) * q + (n - y) * p; return Math.abs(v) < 0.8 ? -0.9 : Math.sin((u - Math.abs(v)) * 0.9) * 0.4 + 0.3; }); };
      for (const [x, y, a, l] of [[0, 0, 0.5, 44], [0, 20, 0.2, 34], [118, 0, 2.4, 44], [120, 30, 2.9, 30], [0, 118, -0.6, 42], [118, 118, -2.4, 46], [118, 96, -2.9, 34], [0, 70, -0.2, 26], [30, 0, 1.1, 30]]) leaf(x, y, a, l, TEAL);
      b.line(-2, 98, 122, 88, 4.6, BROWN, (x, y) => Math.sin(x * 0.3 + y * 1.6) * 0.6).shape([[62, 82], [78, 80], [84, 116], [74, 119]], MIDNIGHT, (x) => (x % 5 ? 0.1 : -0.8));
      b.oval(62, 66, 19, 27, MIDNIGHT, ball(66, 58, 26)).oval(54, 38, 17, 16, MIDNIGHT, ball(56, 34, 18)).oval(50, 50, 13.5, 16, YELLOW, (x, y) => 0.6 - (y - 38) / 26 + Math.sin(x * 0.9) * 0.15).oval(51, 65, 10, 3.4, RED).oval(68, 70, 10, 19, MIDNIGHT, (x, y) => ((x + y) % 7 < 2 ? 0.9 : -0.2));
      b.each((x, y) => x <= 46 && x >= 4 && y >= 27 + ((46 - x) / 42) ** 3 * 14 - Math.sin((46 - x) / 42 * 3) * 5 && y <= 45 + ((46 - x) / 42) ** 2 * 7, ORANGE, (x, y) => 0.8 - (y - 24) / 18).each((x, y) => x <= 46 && x >= 4 && y >= 39 + ((46 - x) / 42) ** 2 * 6 && y <= 45 + ((46 - x) / 42) ** 2 * 7, RED).each((x, y) => x <= 12 && x >= 2 && y >= 36 && y <= 53 && Math.hypot(x - 14, y - 43) < 11, MIDNIGHT).rect(44, 27, 46, 45, CREAM);
      b.oval(55, 33, 5.4, 5.4, SKY).oval(55, 33, 2.7, 2.7, MIDNIGHT, () => -1).oval(54, 32, 1, 1, CREAM).line(56, 90, 55, 97, 1.6, SKY).line(64, 90, 65, 96, 1.6, SKY);
      for (const [x, y, c] of [[22, 88, PINK], [100, 80, PURPLE], [106, 60, PINK], [18, 108, PURPLE], [92, 14, PINK]]) { for (let i = 0; i < 5; i++) b.oval(x + Math.cos(i * 1.257) * 5, y + Math.sin(i * 1.257) * 5, 3.9, 3.9, c); b.oval(x, y, 2.6, 2.6, YELLOW); }
      return b;
    } },
    { name: 'Snowy village', fine: true, slots: 10, columns: 5, mix: 16, seed: 4, hidden: 0.06, ice: [[4, 100, 20, 112, 5]], mood: 'snow', sky: ['#0b1434', '#4a4a80'], paint: () => {
      const b = board(MIDNIGHT, fade(0, 74, -0.7, 0.8), 120).oval(96, 20, 11, 11, CREAM);
      [[8, 10], [22, 24], [34, 8], [52, 16], [72, 6], [112, 42], [12, 42], [78, 30], [44, 34], [110, 8]].forEach(([x, y]) => b.oval(x, y, 1.4, 1.4, CREAM));
      b.each((x, y) => y >= 60 + Math.sin(x * 0.06) * 9, PURPLE, (x, y) => 0.6 - (y - 52) / 26).each((x, y) => y >= 88 + Math.sin(x * 0.05 + 1) * 4, CREAM, (x, y) => 0.7 - (y - 84) / 38);
      const house = (x, y, w, h, c, roof) => {
        b.rect(x, y - h, x + w, y, c, (p, q) => (q % 4 === 0 ? -0.6 : 0.3)).rect(x + w * 0.68, y - h - roof - 1, x + w * 0.68 + 4, y - h - 2, BROWN).shape([[x + w / 2, y - h - roof], [x + w + 4, y - h + 1.5], [x - 3, y - h + 1.5]], CREAM, ball(x + w / 2 - 4, y - h - roof / 2, w / 2));
        for (const p of [0.14, 0.62]) b.rect(Math.round(x + w * p), y - h + 5, Math.round(x + w * p) + 5, y - h + 11, YELLOW, (m, n) => (n === y - h + 8 ? -0.9 : 0.7));
        b.rect(Math.round(x + w * 0.4), y - 9, Math.round(x + w * 0.4) + 5, y, BROWN, () => -0.3);
      };
      b.rect(50, 48, 62, 92, BLUE, (x, y) => (y % 5 === 0 ? -0.6 : 0.3)).shape([[56.5, 18], [65, 49], [48, 49]], CREAM, ball(53, 38, 14)).oval(56, 58, 3.4, 3.4, YELLOW).line(56.5, 10, 56.5, 19, 0.8, YELLOW).line(53.5, 13.5, 59.5, 13.5, 0.8, YELLOW).rect(53, 82, 59, 92, BROWN);
      house(4, 90, 22, 20, RED, 13); house(28, 93, 20, 18, TEAL, 12); house(65, 93, 22, 21, ORANGE, 13); house(94, 90, 22, 19, RED, 13);
      const tree = (x, y, h) => { b.rect(x - 1, y - 3, x + 1, y + 3, BROWN); for (let i = 0; i < 4; i++) b.shape([[x, y - h + i * h * 0.2 - 1], [x + h * (0.14 + i * 0.08), y - h + (i + 1.7) * h * 0.2], [x - h * (0.14 + i * 0.08), y - h + (i + 1.7) * h * 0.2]], GREEN, (p) => (p < x ? 0.4 : -0.6)); };
      tree(89, 112, 34); tree(16, 116, 22); tree(108, 114, 20);
      [[86, 90], [92, 95], [84, 99], [90, 102], [81, 106], [96, 105], [88, 108]].forEach(([x, y], i) => b.oval(x, y, 1.6, 1.6, [RED, YELLOW, SKY][i % 3], () => 0.9)); b.oval(89, 78, 2.6, 2.6, YELLOW);
      b.oval(48, 108, 7, 6, CREAM, ball(46, 105, 7)).oval(48, 99, 4.6, 4.4, CREAM).rect(45, 91, 51, 95, MIDNIGHT).rect(43, 95, 53, 96, MIDNIGHT).shape([[48, 99], [55, 100.5], [48, 101.5]], ORANGE).oval(46.5, 98, 0.9, 0.9, MIDNIGHT).line(44, 103, 52, 103, 1.2, RED);
      return b;
    } },
    // ---- Added 2 January 2027: the second trail (see `trails` below) ----
    { name: 'Strawberry', slots: 7, columns: 4, mix: 16, seed: 3, mood: 'butterflies', sky: ['#17404a', '#4d8a6a'], paint: () => {
      const b = board(SKY, fade(0, 78)).each((x, y) => y >= 20 && y <= 72 && Math.abs(x - 40) <= 27 * Math.sqrt(Math.max(0, 1 - ((y - 32) / (y < 32 ? 15 : 41)) ** 2)), RED, ball(36, 36, 30));
      for (let r = 0; r < 5; r++) for (let c = -2; c <= 2; c++) { const x = 40 + c * 10 + (r % 2 ? 5 : 0), y = 32 + r * 8; if (Math.abs(x - 40) < 24 - r * 4.4) b.oval(x, y, 1.3, 1.9, YELLOW, () => 0.7); }
      return b.line(40, 20, 44, 5, 1.8, GREEN).shape([[40, 14], [52, 12], [66, 20], [56, 22], [52, 30], [44, 24], [40, 33], [35, 24], [27, 30], [24, 22], [14, 20], [28, 12]], GREEN, (x, y) => (Math.abs(x - 40) % 6 < 2 ? -0.5 : 0.4)).each(lawn(74), GREEN, tufts);
    } },
    { name: 'Pumpkin', slots: 6, columns: 4, mix: 12, seed: 2, mood: 'leaves', sky: ['#2c2140', '#8a4a35'], paint: () => {
      const b = board(PURPLE, fade(0, 66, -0.8, 0.8)).oval(62, 15, 9, 9, YELLOW).each((x, y) => y >= 64 + Math.sin(x * 0.1) * 2, BROWN, (x, y) => Math.sin(x * 0.7 + y) * 0.6);
      for (const [x, r] of [[20, 14], [60, 14], [29, 16], [51, 16], [40, 15]]) b.oval(x, 48, r, 21, ORANGE, (p, q) => 0.8 - Math.abs(p - x + 2) / r * 1.5 - (q - 30) / 70);
      return b.shape([[36, 29], [37, 18], [32, 12], [37, 10], [43, 18], [45, 29]], GREEN, tube(40, 5)).line(44, 25, 56, 20, 1, GREEN).line(56, 20, 60, 25, 1, GREEN).oval(64, 30, 7, 4.5, GREEN).oval(9, 70, 5, 3, RED).oval(71, 73, 5, 3, RED);
    } },
    { name: 'Kite', slots: 8, columns: 4, mix: 12, seed: 4, mood: 'motes', sky: ['#1b466b', '#5b93a5'], paint: () => {
      const b = board(SKY, fade(0, 72)).cloud(14, 20, 1.2).cloud(68, 50, 1.1);
      b.shape([[46, 4], [68, 24], [46, 24]], YELLOW, fade(4, 24, 0.9, 0)).shape([[46, 4], [46, 24], [26, 24]], RED, fade(4, 24, 0.9, 0)).shape([[26, 24], [46, 24], [46, 54]], BLUE, fade(24, 54, 0.8, -0.4)).shape([[46, 24], [68, 24], [46, 54]], GREEN, fade(24, 54, 0.8, -0.4));
      for (let i = 0; i < 30; i++) { const t = i / 29; b.oval(46 - t * 39, 54 + t * 8 + Math.sin(t * 9) * 4, 0.9, 0.9, BROWN); }
      for (const t of [0.25, 0.55, 0.85]) { const x = 46 - t * 39, y = 54 + t * 8 + Math.sin(t * 9) * 4; b.shape([[x, y], [x - 5, y - 3], [x - 5, y + 3]], PINK).shape([[x, y], [x + 5, y - 3], [x + 5, y + 3]], PINK); }
      return b.each((x, y) => y >= 71 + Math.sin(x * 0.09 + 1) * 3, GREEN, tufts);
    } },
    { name: 'Snail', slots: 7, columns: 4, mix: 7, seed: 2, order: '444a8144842a4a87a8a22a7aa27aa2a27aaaa28aa7aa', mood: 'fireflies', sky: ['#163b3a', '#4c7a4c'], paint: () => {
      const spiral = (x, y) => { const d = Math.hypot(x - 36, y - 40), a = Math.atan2(y - 40, x - 36); return ((d - a * 1.6 + 20) % 10 + 10) % 10 < 4; };
      const b = board(SKY, fade(0, 70)).each((x, y) => y >= 56 && y <= 67 && x >= 8 + (67 - y) * 0.8 && x <= 66, CREAM, fade(56, 67, 0.7, -0.5)).line(62, 61, 66, 40, 5.4, CREAM).oval(67, 37, 7, 6.4, CREAM)
        .line(65, 33, 61, 22, 1, CREAM).line(69, 33, 74, 23, 1, CREAM).oval(61, 21, 2.2, 2.2, BROWN).oval(74, 22, 2.2, 2.2, BROWN).line(68, 40, 72, 39, 0.7, RED)
        .oval(36, 40, 24, 22, ORANGE).each((x, y) => ((x - 36) / 24) ** 2 + ((y - 40) / 22) ** 2 <= 1 && spiral(x, y), BROWN, ball(34, 36, 24));
      return b.each(lawn(67), GREEN, tufts).line(10, 76, 10, 66, 0.9, CREAM).oval(10, 65, 4.5, 3, RED);
    } },
    { name: 'Crab', slots: 8, columns: 4, mix: 7, seed: 4, order: '3331331933313131b313b2113ba1abba1abaaaaaba58a1b', mood: 'bubbles', sky: ['#0f3b5c', '#4f97a0'], paint: () => {
      const b = board(SKY, fade(0, 30)).each((x, y) => y >= 20 + Math.sin(x * 0.2), TEAL, waves).each((x, y) => y >= 40 + Math.sin(x * 0.11) * 2, YELLOW, (x, y) => Math.sin(x * 0.3 + y * 1.1) * 0.6);
      for (const s of [-1, 1]) { const X = d => 40 + s * d;
        for (const [d, y] of [[30, 66], [26, 71], [21, 74]]) b.line(X(13), 56, X(d), y - 7, 1.5, RED).line(X(d), y - 7, X(d + 2), y, 1.3, RED);
        b.line(X(17), 50, X(28), 38, 2.4, RED).oval(X(29), 30, 8, 9, RED).shape([[X(29), 31], [X(25), 18], [X(34), 18]], TEAL, waves).line(X(7), 42, X(8), 32, 1.2, RED).oval(X(8), 30, 3.6, 3.8, CREAM).oval(X(7.4), 30, 1.6, 2, BLUE, () => -1); }
      b.oval(40, 53, 20, 13, RED, ball(36, 48, 17)).oval(33, 48, 2, 1.5, ORANGE).oval(47, 48, 2, 1.5, ORANGE).oval(40, 45, 2.2, 1.5, ORANGE);
      return b.each((x, y) => Math.abs(Math.hypot(x - 40, y - 52) - 7) < 0.9 && y > 55, CREAM).oval(68, 74, 4, 2.6, PINK).oval(10, 54, 3, 2, PINK);
    } },
    { name: 'Rainy day', slots: 8, columns: 4, mix: 9, seed: 1, hidden: 0.1, order: '55aaa85aaaa5aaa7aaaa313aa1aaa3aa1aaa3aa1a31a', mood: 'bubbles', sky: ['#1f2b45', '#56708a'], paint: () => {
      const b = board(SKY, fade(0, 70, -0.9, 0.4)); for (let i = 0; i < 26; i++) { const x = (i * 29) % 80, y = (i * 47) % 66; b.line(x, y, x - 1.5, y + 4, 0.6, BLUE, () => 0.5); }
      const dome = (x, y) => y <= 42 - 2.6 * Math.abs(Math.sin((x - 8) / 64 * Math.PI * 4)) && ((x - 40) / 32) ** 2 + ((y - 42) / 30) ** 2 <= 1;
      [RED, YELLOW, RED, YELLOW].forEach((c, i) => b.each((x, y) => dome(x, y) && Math.min(3, Math.floor((Math.asin(Math.max(-1, Math.min(1, (x - 40) / (32 * Math.sqrt(Math.max(0.01, 1 - ((y - 42) / 30) ** 2)))))) / Math.PI + 0.5) * 4)) === i, c, ball(36, 30, 32)));
      return b.line(40, 12, 40, 7, 1, BROWN).line(40, 41, 40, 65, 1.2, BROWN).each((x, y) => y >= 64 && Math.abs(Math.hypot(x - 44, y - 64) - 4.4) < 1.3, BROWN).each((x, y) => y >= 72 + Math.sin(x * 0.3), BLUE, waves).oval(20, 76, 11, 1.2, CREAM).oval(60, 75, 9, 1.2, CREAM);
    } },
    { name: 'Panda', slots: 7, columns: 4, mix: 9, seed: 2, hidden: 0.1, order: '8c4bc48ccbc84b4389bc48884bc8748b844c8b4484bc4', mood: 'leaves', sky: ['#17423c', '#5a8a55'], paint: () => {
      const b = board(GREEN, fade(0, 80, -0.6, 0.5)); for (const x of [6, 17, 64, 75]) b.rect(x - 2, 0, x + 2, 79, TEAL, (p, q) => ((q + x) % 15 === 0 ? -1 : 0.6 - Math.abs(p - x + 1) * 0.4));
      b.oval(40, 68, 25, 20, MIDNIGHT).oval(40, 71, 15, 15, CREAM).oval(21, 15, 8, 8, MIDNIGHT).oval(59, 15, 8, 8, MIDNIGHT).oval(40, 32, 25, 22, CREAM);
      for (const s of [-1, 1]) b.each((x, y) => { const p = x - 40 - s * 11, q = y - 31, u = p * 0.8 + s * q * 0.6, v = -s * p * 0.6 + q * 0.8; return (u / 5) ** 2 + (v / 7.4) ** 2 <= 1; }, MIDNIGHT).oval(40 + s * 10, 30, 2.5, 2.7, CREAM).oval(40 + s * 9.5, 30, 1.3, 1.6, BROWN, () => -1).oval(40 + s * 18, 40, 3.4, 2.2, PINK);
      b.oval(40, 40, 3.4, 2.3, MIDNIGHT).line(40, 42, 40, 46, 0.6, MIDNIGHT).line(40, 46, 35, 44.5, 0.7, MIDNIGHT).line(40, 46, 45, 44.5, 0.7, MIDNIGHT);
      return b.line(26, 74, 60, 58, 1.5, YELLOW, x => (x % 8 === 0 ? -0.8 : 0.4)).oval(28, 70, 6.5, 6, MIDNIGHT).oval(52, 64, 6.5, 6, MIDNIGHT).shape([[60, 58], [72, 50], [66, 60]], YELLOW);
    } },
    { name: 'Hedgehog', slots: 7, columns: 4, mix: 16, seed: 2, locked: 0.1, mood: 'leaves', sky: ['#2e2a3c', '#8c5d3c'], paint: () => {
      const b = board(ORANGE, fade(0, 70, -0.4, 0.9)).oval(66, 14, 8, 8, YELLOW).each((x, y) => y >= 64 + Math.sin(x * 0.13) * 1.5, GREEN, tufts);
      b.each((x, y) => { const a = Math.atan2(y - 52, x - 34), d = Math.hypot((x - 34) / 1.12, y - 52); return y <= 66 && d <= 25 + 3.5 * Math.abs(Math.sin(a * 14)); }, BROWN, (x, y) => Math.sin(Math.atan2(y - 60, x - 40) * 26 + Math.hypot(x - 40, y - 60) * 0.35) * 0.9);
      b.each((x, y) => x >= 46 && y <= 67 && ((x - 50) / 23) ** 2 + ((y - 57) / 11) ** 2 <= 1, CREAM, ball(52, 52, 14)).oval(73, 56, 2.8, 2.6, MIDNIGHT).oval(59, 52, 1.9, 2.2, MIDNIGHT, () => -1).oval(47, 46, 4.4, 4.8, CREAM).oval(47, 46.5, 2.4, 2.8, PINK).oval(62, 60, 3, 1.8, PINK);
      for (const x of [22, 34, 50, 60]) b.oval(x, 67.5, 4, 2, CREAM);
      for (const [x, y, c] of [[22, 30, RED], [40, 24, YELLOW], [10, 72, RED], [44, 75, YELLOW], [70, 73, RED]]) b.shape([[x - 5, y], [x, y - 3.5], [x + 6, y], [x, y + 3.5]], c, (p, q) => (q === y ? -0.8 : 0.3));
      return b;
    } },
    { name: 'Elephant', slots: 7, columns: 5, mix: 7, seed: 2, hidden: 0.12, order: '4449a984a7499a9aa9aa195aa9ca99999959399a99139', mood: 'butterflies', sky: ['#3a2c55', '#a3655a'], paint: () => {
      const b = board(PINK, fade(0, 68)).oval(14, 15, 9, 9, YELLOW).each(lawn(68), GREEN, tufts).oval(32, 42, 24, 18, SKY, ball(30, 34, 24));
      for (const x of [15, 28, 41]) b.rect(x, 50, x + 9, 71, SKY, tube(x + 4.5, 5)).rect(x + 1, 69, x + 8, 71, CREAM);
      b.line(9, 38, 4, 54, 1, SKY).oval(4, 55, 1.8, 2.6, BROWN).oval(58, 32, 15, 15, SKY, ball(54, 26, 16)).line(68, 36, 72, 54, 4.6, SKY, (x, y) => (y % 5 === 0 ? -0.8 : 0.2)).line(72, 54, 77, 50, 3.2, SKY).shape([[61, 44], [66, 44], [70, 52]], CREAM);
      b.oval(48, 33, 11, 14, BLUE, ball(46, 28, 14)).oval(49, 34, 7, 9.5, PINK).oval(64, 29, 2, 2.3, MIDNIGHT, () => -1).oval(64.6, 28.2, 0.8, 0.8, CREAM);
      return b.each((x, y) => y >= 24 && y <= 46 && x >= 18 && x <= 34 && ((x - 32) / 24) ** 2 + ((y - 42) / 18) ** 2 <= 1, RED, x => (x % 5 ? 0.2 : -0.5)).each((x, y) => y >= 43 && y <= 46 && x >= 18 && x <= 34, YELLOW);
    } },
    { name: 'Seahorse', slots: 8, columns: 5, mix: 8, seed: 2, hidden: 0.12, ice: [[5, 8, 19, 22, 10]], mood: 'bubbles', sky: ['#0b2a50', '#23808a'], paint: () => {
      const ribs = (x, y) => (y % 5 < 2 ? -0.7 : 0.5), b = board(TEAL, (x, y) => 0.8 - y / 46 + Math.sin((x - y * 0.5) * 0.24) * 0.25);
      b.shape([[28, 36], [14, 34], [17, 46], [28, 50]], PINK, (x, y) => Math.sin(y * 1.2 + x * 0.3) * 0.7).oval(38, 42, 12, 15, YELLOW, ribs).line(41, 32, 42, 20, 7.5, YELLOW, ribs).oval(43, 18, 10, 9, YELLOW).line(50, 20, 66, 24, 3, YELLOW);
      for (let i = 0; i < 46; i++) { const t = i / 45, a = (t - 0.25) / 0.75 * 6.6, r = 8.5 - a * 1.05, w = 5.6 - t * 4.2; t < 0.25 ? b.oval(38 - t * 14, 53 + t * 36, w, w, YELLOW, ribs) : b.oval(43 - Math.cos(a) * r, 62 + Math.sin(a) * r, w, w, YELLOW, ribs); }
      b.shape([[36, 12], [34, 2], [40, 7], [44, 1], [46, 7], [52, 4], [50, 12]], ORANGE).oval(41, 43, 6, 11, ORANGE, ribs).oval(46, 16, 2.7, 2.9, CREAM).oval(46.6, 16, 1.5, 1.8, MIDNIGHT, () => -1);
      for (const [x, h] of [[8, 24], [14, 16], [66, 20], [73, 30]]) b.each((p, q) => q >= 74 - h && Math.abs(p - x - Math.sin(q * 0.35) * 2) < 1.7, GREEN, (p, q) => Math.sin(q) * 0.5);
      return b.oval(64, 12, 2, 2, CREAM).oval(70, 5, 1.5, 1.5, CREAM).each((x, y) => y >= 73 + Math.sin(x * 0.16) * 1.5, CREAM, (x, y) => Math.sin(x * 0.4 + y * 1.4) * 0.6);
    } },
    { name: 'Dragonfly', slots: 7, columns: 5, mix: 9, seed: 4, roped: 0.12, order: 'bbb49b4bb48bb4444644444654a444644a444a44615a4', mood: 'fireflies', sky: ['#14353f', '#4f8f6a'], paint: () => {
      const wing = (b, x, y, a, len, w, c) => { const p = Math.cos(a), q = Math.sin(a); return b.each((m, n) => { const u = (m - x) * p + (n - y) * q, v = -(m - x) * q + (n - y) * p; return u > 0 && u < len && Math.abs(v) < w * Math.sin(Math.PI * (u / len) ** 0.6); }, c, (m, n) => { const u = (m - x) * p + (n - y) * q, v = -(m - x) * q + (n - y) * p; return Math.round(u) % 6 === 0 || Math.round(v) === 0 ? -0.7 : 0.6; }); };
      const b = board(GREEN, fade(0, 60, -0.8, 0.7)).each((x, y) => y >= 60 + Math.sin(x * 0.2), TEAL, waves);
      for (const [x, y] of [[13, 68], [66, 71]]) b.oval(x, y, 11, 4, GREEN, (p, q) => (p > x && Math.abs(q - y) < 1 ? -1 : 0.3)).oval(x - 2, y - 4, 4, 3.4, PINK).oval(x - 2, y - 5, 2, 2, CREAM);
      wing(b, 40, 25, -0.28, 37, 7, SKY); wing(b, 40, 25, Math.PI + 0.28, 37, 7, SKY); wing(b, 40, 29, 0.3, 32, 7.5, PURPLE); wing(b, 40, 29, Math.PI - 0.3, 32, 7.5, PURPLE);
      return b.line(40, 30, 40, 62, 2.4, BLUE, (x, y) => (y % 5 < 2 ? -0.8 : 0.7)).oval(40, 26, 4.6, 7, BLUE).oval(40, 16, 4, 3.4, BLUE).oval(36.5, 14.5, 3, 3, RED).oval(43.5, 14.5, 3, 3, RED);
    } },
    { name: 'Dinosaur', slots: 9, columns: 5, mix: 5, seed: 1, hidden: 0.15, mood: 'leaves', sky: ['#3b2440', '#b0603f'], paint: () => {
      const b = board(YELLOW, fade(0, 64, -0.5, 0.9)).shape([[46, 60], [60, 24], [68, 24], [80, 52], [80, 62]], BROWN, (x) => (x > 64 ? -0.5 : 0.4)).shape([[60, 24], [68, 24], [71, 32], [66, 30], [63, 34], [58, 30]], RED).oval(66, 15, 7, 5, CREAM).oval(72, 8, 6, 4, CREAM)
        .each(lawn(64), GREEN, tufts);
      b.shape([[18, 56], [2, 62], [1, 66], [24, 66]], TEAL).oval(32, 52, 20, 13, TEAL, ball(30, 46, 18)).line(44, 46, 48, 20, 5, TEAL, (x, y) => 0.5 - (x - 42) / 9).oval(52, 16, 9, 6.4, TEAL);
      for (const x of [18, 28, 37, 46]) b.rect(x, 55, x + 6, 72, TEAL, tube(x + 3, 4));
      for (const [x, y] of [[8, 58], [15, 50], [23, 41], [32, 37], [39, 34], [41, 25], [43, 15]]) b.shape([[x - 3, y + 3], [x, y - 4], [x + 4, y + 2]], ORANGE);
      return b.oval(55, 14, 1.7, 1.9, MIDNIGHT, () => -1).line(54, 19, 60, 18, 0.6, MIDNIGHT).oval(26, 47, 2.4, 2, GREEN).oval(34, 45, 2, 1.7, GREEN).oval(20, 52, 2, 1.7, GREEN).line(74, 66, 74, 46, 1.4, BROWN).oval(74, 45, 6, 5, GREEN);
    } },
    { name: 'Submarine', slots: 9, columns: 6, mix: 9, seed: 2, hidden: 0.12, locked: 0.08, mood: 'bubbles', sky: ['#0a2444', '#1f6a86'], paint: () => {
      const b = board(BLUE, (x, y) => 0.9 - y / 40 + Math.sin((x + y * 0.6) * 0.2) * 0.2).each((x, y) => y >= 66 + Math.sin(x * 0.14) * 3, MIDNIGHT, (x, y) => Math.sin(x * 0.5 + y) * 0.5);
      b.shape([[60, 40], [79, 48], [79, 24], [60, 32]], YELLOW, () => 0.5).rect(28, 16, 48, 28, YELLOW, tube(38, 11)).rect(40, 5, 43, 16, RED, tube(41, 2)).rect(32, 5, 43, 8, RED).rect(30, 5, 32, 9, SKY)
        .oval(38, 38, 31, 16, YELLOW, ball(34, 28, 20)).each((x, y) => y >= 45 && ((x - 38) / 31) ** 2 + ((y - 38) / 16) ** 2 <= 1, ORANGE, () => -0.1);
      for (const x of [20, 37, 54]) b.oval(x, 36, 6.4, 6.4, RED).oval(x, 36, 4.5, 4.5, SKY).oval(x - 1.5, 34.4, 1.2, 1.2, CREAM);
      b.rect(74, 27, 77, 45, RED, (x, y) => (y % 4 ? 0.4 : -0.8));
      for (const [x, y, r] of [[30, 2, 1.6], [66, 14, 2.4], [72, 7, 1.7], [60, 5, 1.3], [8, 14, 2]]) b.oval(x, y, r, r, CREAM);
      return b.oval(15, 64, 6, 3.4, PINK).shape([[20, 64], [25, 60], [25, 68]], PINK).oval(12, 63.5, 0.8, 0.8, MIDNIGHT).line(58, 78, 58, 64, 1.5, GREEN).line(64, 78, 66, 60, 1.5, GREEN).line(70, 78, 69, 66, 1.5, GREEN);
    } },
    { name: 'Poppies', slots: 8, columns: 5, mix: 12, seed: 4, roped: 0.1, hidden: 0.08, mood: 'petals', sky: ['#24466b', '#7fa08a'], paint: () => {
      const b = board(SKY, fade(0, 50)).cloud(18, 12, 1.2).cloud(62, 18, 1).each((x, y) => y >= 46 + Math.sin(x * 0.07) * 4, YELLOW, tufts).each((x, y) => y >= 56 + Math.sin(x * 0.1 + 2) * 2, GREEN, tufts);
      for (const [x, y, r] of [[18, 36, 11], [42, 26, 13], [64, 40, 11], [30, 58, 8], [54, 62, 8]]) {
        b.line(x, y, x + 2, 79, 1.1, GREEN, () => -0.8).oval(x - r * 0.45, y - 1, r * 0.72, r * 0.78, RED, ball(x - r * 0.5, y - 3, r)).oval(x + r * 0.45, y - 1, r * 0.72, r * 0.78, RED, ball(x + r * 0.4, y - 3, r)).oval(x, y + r * 0.35, r * 0.85, r * 0.6, RED, ball(x, y - 1, r)).oval(x, y, r * 0.3, r * 0.28, MIDNIGHT).oval(x, y, r * 0.12, r * 0.12, YELLOW);
      }
      for (const [x, y] of [[8, 62], [74, 64], [42, 70], [16, 74], [68, 75]]) b.oval(x, y, 2.6, 2.6, BLUE).oval(x, y, 0.9, 0.9, CREAM);
      return b;
    } },
    { name: 'Giraffe', slots: 7, columns: 5, mix: 9, seed: 1, hidden: 0.15, roped: 0.08, order: 'a37aa3a7a4a4a3a4a7aa4a3aaaaaaa3aaaaa7a38ca3', mood: 'motes', sky: ['#40304e', '#c07a45'], paint: () => {
      const hide = (x, y) => Math.sin(x * 0.75 + Math.sin(y * 0.5) * 1.5) + Math.sin(y * 0.62 + Math.cos(x * 0.45) * 1.4) > 0.25;
      const neck = (x, y) => y >= 26 && Math.abs(x - 34 + (y - 26) * 0.2) <= 8 + (y - 26) * 0.16;
      const b = board(SKY, fade(0, 80)).oval(66, 62, 15, 11, GREEN, (x, y) => Math.sin(x * 0.9) * Math.sin(y) * 0.7).oval(74, 54, 10, 8, GREEN, (x, y) => Math.sin(x * 0.9) * Math.sin(y) * 0.7).rect(64, 70, 67, 79, BROWN)
        .each(neck, YELLOW, (x, y) => 0.6 - (x - 28) / 20).each((x, y) => neck(x, y) && hide(x, y), BROWN);
      for (const x of [31, 43]) b.line(x, 14, x - 1 + (x > 37 ? 2 : 0), 5, 1.2, YELLOW).oval(x - 1 + (x > 37 ? 2 : 0), 4, 2.3, 2, BROWN);
      b.shape([[28, 17], [14, 12], [20, 23]], YELLOW).shape([[46, 17], [60, 12], [54, 23]], YELLOW).oval(37, 21, 11.5, 10, YELLOW).oval(40, 33, 9.5, 8, CREAM, ball(38, 30, 9)).oval(36.5, 33, 1.1, 1.5, BROWN, () => -1).oval(44, 33, 1.1, 1.5, BROWN, () => -1).line(37, 37.5, 44, 37.5, 0.6, BROWN);
      for (const x of [31, 45]) b.oval(x, 20, 2.8, 3.2, MIDNIGHT).oval(x - 0.7, 19, 0.9, 1, CREAM);
      return b.line(44, 38, 56, 42, 0.8, GREEN).oval(57, 42, 4, 2.4, GREEN).oval(52, 45, 3.4, 2, GREEN);
    } },
    { name: 'Treehouse', slots: 8, columns: 5, mix: 9, seed: 3, hidden: 0.1, ice: [[3, 3, 16, 16, 12]], order: '4466946476667666684642674686464644341546421', mood: 'fireflies', sky: ['#14284a', '#4a6b50'], paint: () => {
      const leafy = (x, y) => Math.sin(x * 0.8 + y * 0.3) * Math.sin(y * 0.9) * 0.8, b = board(PURPLE, fade(0, 70, -0.7, 0.8)).oval(68, 11, 6.5, 6.5, CREAM).each(lawn(70), GREEN, tufts);
      b.shape([[33, 79], [36, 50], [45, 50], [49, 79]], BROWN, x => Math.sin(x * 1.3) * 0.7).line(40, 56, 64, 34, 3, BROWN).line(38, 56, 16, 36, 3, BROWN);
      for (const [x, y, r] of [[16, 30, 13], [64, 30, 13], [28, 17, 14], [52, 17, 14], [40, 12, 12]]) b.oval(x, y, r, r * 0.85, GREEN, leafy);
      b.rect(22, 50, 58, 53, BROWN, () => 0.5).rect(26, 31, 54, 50, ORANGE, (x) => (x % 5 === 0 ? -0.8 : 0.3)).shape([[40, 15], [60, 32], [20, 32]], RED, (x, y) => (y % 4 === 0 ? -0.8 : 0.3)).rect(30, 36, 37, 43, YELLOW, (x, y) => (x === 33 || y === 39 ? -1 : 0.8)).rect(43, 36, 50, 50, BLUE, x => (x % 4 ? 0.2 : -0.6)).oval(48.5, 43, 0.8, 0.8, YELLOW);
      for (const x of [51, 57]) b.line(x, 53, x + 1, 73, 0.6, CREAM); for (let y = 56; y < 73; y += 4) b.rect(51, y, 58, y, CREAM);
      return b.line(18, 42, 18, 58, 0.5, CREAM).line(12, 42, 12, 58, 0.5, CREAM).rect(10, 58, 20, 60, RED).oval(8, 74, 3, 2, PINK).oval(70, 74, 3, 2, PINK);
    } },
    { name: 'Big wheel', slots: 10, columns: 5, mix: 6, seed: 4, mood: 'lanterns', sky: ['#141238', '#6b3a66'], paint: () => {
      const b = board(MIDNIGHT, fade(0, 72, -0.7, 0.9)), cx = 40, cy = 34;
      for (const [x, y] of [[5, 6], [12, 20], [72, 5], [76, 24], [6, 46], [74, 48]]) b.each((p, q) => Math.abs(p - x) + Math.abs(q - y) <= 1.6, CREAM, () => 1);
      b.line(cx, cy, 24, 72, 1.6, TEAL).line(cx, cy, 56, 72, 1.6, TEAL).each((x, y) => Math.abs(Math.hypot(x - cx, y - cy) - 26) < 1.6, YELLOW, (x, y) => ((x + y) % 4 < 2 ? 1 : -0.3)).each((x, y) => Math.abs(Math.hypot(x - cx, y - cy) - 18) < 0.8, RED);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2, x = cx + Math.cos(a) * 26, y = cy + Math.sin(a) * 26, c = [RED, TEAL][i % 2]; b.line(cx, cy, x, y, 0.6, CREAM).each((p, q) => Math.hypot(p - x, q - y - 2) <= 5.2 && q >= y + 1, c, ball(x, y + 2, 5)).each((p, q) => Math.abs(q - y + 2.4) < 1.5 && Math.abs(p - x) < 4.6 - Math.abs(q - y + 2) * 0.8, c).rect(Math.round(x - 4), Math.round(y - 1), Math.round(x - 4), Math.round(y + 1), CREAM).rect(Math.round(x + 4), Math.round(y - 1), Math.round(x + 4), Math.round(y + 1), CREAM); }
      b.oval(cx, cy, 4, 4, RED).oval(cx, cy, 1.6, 1.6, YELLOW).each((x, y) => y >= 71, PURPLE, tufts);
      for (const [x, c] of [[1, RED], [62, TEAL]]) b.each((p, q) => p >= x && p <= x + 16 && q >= 64 && q <= 78, CREAM, (p) => 0.3).each((p, q) => q >= 57 && q <= 65 && p >= x - 1 + Math.abs(q - 65) * 0.9 && p <= x + 17 - Math.abs(q - 65) * 0.9, c, p => (p % 4 < 2 ? 0.8 : -0.6)).rect(x + 6, 68, x + 10, 78, c);
      return b;
    } },
    { name: 'Hippo bath', slots: 8, columns: 5, mix: 16, seed: 4, hidden: 0.15, mood: 'bubbles', sky: ['#24395a', '#7a6a8c'], paint: () => {
      const tile = (x, y) => (x % 10 === 0 || y % 10 === 0 ? -0.8 : 0.5), b = board(SKY, tile).rect(0, 66, 79, 79, TEAL, (x, y) => ((x >> 3) + (y >> 2)) % 2 ? 0.5 : -0.4);
      b.oval(24, 14, 4.6, 5, PURPLE).oval(50, 14, 4.6, 5, PURPLE).oval(24, 14.6, 2.2, 2.6, PINK).oval(50, 14.6, 2.2, 2.6, PINK).oval(37, 24, 17, 13, PURPLE, ball(33, 18, 16)).oval(37, 37, 21, 11, PURPLE, ball(33, 30, 18)).oval(29, 33, 2.4, 1.7, MIDNIGHT).oval(45, 33, 2.4, 1.7, MIDNIGHT).line(26, 41, 48, 41, 0.7, MIDNIGHT).rect(30, 42, 33, 44, CREAM).rect(41, 42, 44, 44, CREAM);
      for (const x of [30, 44]) b.oval(x, 20, 3, 3.2, CREAM).oval(x, 20.5, 1.5, 1.8, MIDNIGHT, () => -1);
      b.each((x, y) => y >= 48 && y <= 70 && x >= 5 + (y - 48) * 0.35 && x <= 72 - (y - 48) * 0.35, CREAM, fade(48, 70, 0.8, -0.6)).rect(3, 46, 74, 49, CREAM, () => 1).oval(16, 71, 4, 4, YELLOW).oval(61, 71, 4, 4, YELLOW);
      for (const [x, y, r] of [[10, 45, 5], [18, 43, 5.5], [56, 44, 5.5], [64, 43, 6], [71, 46, 4.5], [70, 28, 3.4], [8, 28, 2.8], [66, 12, 2.4]]) b.oval(x, y, r, r, PINK, ball(x, y, r)).oval(x - r * 0.35, y - r * 0.35, r * 0.25, r * 0.25, CREAM);
      return b.oval(37, 7, 5, 3.4, YELLOW).oval(41, 4, 2.8, 2.6, YELLOW).shape([[43, 3.5], [47, 5], [43, 6]], ORANGE);
    } },
    { name: 'Koi pond', fine: true, slots: 10, columns: 5, mix: 6, seed: 1, mood: 'petals', sky: ['#0b2f3a', '#2f7a74'], paint: () => {
      const b = board(TEAL, (x, y) => Math.sin(Math.hypot(x - 30, y - 90) * 0.35) * 0.35 + Math.sin(Math.hypot(x - 100, y - 20) * 0.3) * 0.3 - 0.1, 120);
      const koi = (x, y, a, k, base, spots) => {
        const p = Math.cos(a), q = Math.sin(a), at = (m, n) => [((m - x) * p + (n - y) * q) / k, (-(m - x) * q + (n - y) * p) / k], bend = u => Math.sin(u * 0.07) * 4, half = u => (u > 20 || u < -24 ? -1 : 8 * Math.sqrt(Math.max(0, 1 - ((u - 6) / (u > 6 ? 14 : 31)) ** 2)));
        b.each((m, n) => { const [u, v] = at(m, n), w = v - bend(u); return u < -20 && u > -38 && Math.abs(w) < (-20 - u) * 0.55 + 1.5 && Math.abs(w) > (-29 - u) * 0.7; }, base, (m, n) => { const [u, v] = at(m, n); return Math.sin(v * 2) * 0.6; })
          .each((m, n) => { const [u, v] = at(m, n), w = Math.abs(v - bend(u)); return u > 0 && u < 10 && w > 5 && w < 5 + (10 - u) * 1.3; }, base, () => -0.3)
          .each((m, n) => { const [u, v] = at(m, n); return Math.abs(v - bend(u)) <= half(u); }, base, (m, n) => { const [u, v] = at(m, n); return 0.7 - Math.abs(v - bend(u) + 2) * 0.16 + (Math.round(u) % 4 === 0 ? -0.35 : 0); });
        for (const [u0, v0, r, c] of spots) b.each((m, n) => { const [u, v] = at(m, n); return Math.abs(v - bend(u)) <= half(u) && Math.hypot(u - u0, (v - bend(u) - v0) * 1.2) < r; }, c, (m, n) => 0.3);
        for (const s of [-4, 4]) b.each((m, n) => { const [u, v] = at(m, n); return Math.hypot(u - 15, v - bend(u) - s) < 1.3; }, MIDNIGHT, () => -1);
      };
      for (const [x, y, r] of [[18, 18, 15], [104, 100, 15], [100, 12, 10], [14, 104, 10], [84, 112, 9]]) b.each((m, n) => Math.hypot(m - x, n - y) <= r && !(Math.abs(Math.atan2(n - y, m - x) - 0.6) < 0.22), GREEN, (m, n) => (Math.round(Math.atan2(n - y, m - x) * 10) % 4 === 0 ? -0.8 : 0.35));
      koi(56, 36, 0.35, 1.25, CREAM, [[12, 0, 6, ORANGE], [-3, 2, 7, ORANGE], [-18, 0, 5, ORANGE]]); koi(74, 78, 3.5, 1.2, ORANGE, [[3, 1, 7, CREAM]]); koi(32, 76, -1.1, 0.95, CREAM, [[6, 0, 6, MIDNIGHT], [-10, 0, 6, MIDNIGHT]]);
      for (const [x, y, k] of [[22, 15, 1], [106, 96, 1.1]]) { for (let i = 0; i < 9; i++) { const a = i * 0.698; b.oval(x + Math.cos(a) * 6 * k, y + Math.sin(a) * 5 * k, 3.4 * k, 3 * k, PINK, () => 0.6 - i % 2 * 0.8); } b.oval(x, y, 3.4 * k, 3 * k, CREAM).oval(x, y, 1.6 * k, 1.5 * k, ORANGE); }
      for (const [x, y] of [[50, 108], [92, 50], [8, 56], [62, 8], [112, 70]]) b.oval(x, y, 2.6, 1.6, PINK, () => 0.8);
      return b;
    } },
    { name: 'Lavender field', fine: true, slots: 11, columns: 6, mix: 6, seed: 1, hidden: 0.04, mood: 'butterflies', sky: ['#3a2f66', '#c07a7a'], paint: () => {
      const b = board(ORANGE, fade(0, 46, -0.5, 1), 120).each((x, y) => y < 18 + Math.sin(x * 0.06) * 5, PINK, fade(0, 20, -0.6, 0.6)).oval(30, 32, 10, 10, YELLOW, () => 0.9);
      b.each((x, y) => y >= 40 + Math.sin(x * 0.05 + 1) * 6, PURPLE, fade(34, 54, 0.6, -0.4)).each((x, y) => y >= 48 + Math.sin(x * 0.07 + 3) * 3, GREEN, tufts);
      const row = (x, y) => (x - 64) / (y - 40) * 5.2; // rows run to a point on the horizon
      b.each((x, y) => y >= 56, GREEN, (x, y) => -0.5 + Math.sin(x * y) * 0.3).each((x, y) => y >= 56 && Math.abs(row(x, y) - Math.round(row(x, y))) < 0.34, PURPLE, (x, y) => 0.9 - Math.abs(row(x, y) - Math.round(row(x, y)) + 0.1) * 4 + Math.sin(x * 1.7 + y * 2.9) * 0.45);
      b.rect(76, 38, 104, 56, CREAM, (x, y) => (x > 94 ? -0.5 : 0.5)).shape([[72, 39], [79, 28], [101, 28], [108, 39]], RED, (x, y) => (y % 3 === 0 ? -0.7 : 0.3)).rect(95, 23, 98, 29, BROWN).rect(81, 43, 85, 48, BROWN).rect(96, 43, 100, 48, BROWN).rect(88, 46, 92, 56, BROWN);
      for (const [x, h] of [[66, 34], [71, 26], [112, 32]]) b.each((p, q) => q >= 57 - h && q <= 57 && Math.abs(p - x) <= 3.6 * Math.sin(Math.min(1, (q - 57 + h) / h * 1.1) * 2.6), GREEN, (p, q) => (p < x ? 0.3 : -0.7));
      for (const [x, y, k] of [[18, 92, 1], [44, 76, 0.7], [98, 86, 0.9]]) b.oval(x - 3 * k, y - 2 * k, 3.4 * k, 3 * k, YELLOW).oval(x + 3 * k, y - 2 * k, 3.4 * k, 3 * k, YELLOW).oval(x - 2 * k, y + 2 * k, 2.2 * k, 2 * k, ORANGE).oval(x + 2 * k, y + 2 * k, 2.2 * k, 2 * k, ORANGE).line(x, y - 3 * k, x, y + 3 * k, 0.8, BROWN);
      return b;
    } },
    { name: 'Lantern river', fine: true, slots: 10, columns: 5, mix: 16, seed: 3, hidden: 0.06, locked: 0.05, mood: 'lanterns', sky: ['#0b1030', '#5a2f55'], paint: () => {
      const b = board(MIDNIGHT, fade(0, 72, -0.8, 0.8), 120).shape([[-1, 74], [-1, 54], [22, 38], [44, 62], [66, 46], [92, 66], [121, 48], [121, 74]], PURPLE, fade(38, 74, 0.6, -0.5)).each((x, y) => y >= 72, BLUE, waves);
      for (const [x, y] of [[8, 12], [30, 6], [54, 20], [78, 5], [112, 16], [40, 34], [96, 36], [6, 34]]) b.oval(x, y, 0.9, 0.9, CREAM, () => 1);
      const lamp = (x, y, k, c) => b.each((p, q) => Math.abs(q - y) <= 8 * k && Math.abs(p - x) <= (6.5 - Math.abs(q - y + 2 * k) / k * 0.22) * k, c, (p, q) => 1 - Math.abs(p - x) / (5 * k) + (q - y) / (14 * k)).oval(x, y - 7.6 * k, 5 * k, 2 * k, c, () => 0.2).oval(x, y + 5 * k, 2.2 * k, 3 * k, YELLOW, () => 1);
      lamp(24, 24, 1.3, ORANGE); lamp(64, 16, 1.05, RED); lamp(94, 20, 1.4, ORANGE); lamp(46, 42, 0.85, RED); lamp(78, 38, 0.7, ORANGE); lamp(108, 42, 0.8, RED); lamp(10, 48, 0.65, RED);
      for (const [x, y, k] of [[22, 84, 1], [60, 80, 0.7], [96, 88, 1.1], [44, 100, 1.2], [78, 108, 1.1], [12, 110, 0.9]]) { b.each((p, q) => q > y + 3 * k && q < y + 14 * k && Math.abs(p - x - Math.sin(q * 1.1) * 1.5) < 5 * k * (1 - (q - y) / (16 * k)) && q % 3, YELLOW, () => -0.3); for (let i = -2; i <= 2; i++) b.shape([[x + i * 3.6 * k - 2.6 * k, y + 3 * k], [x + i * 4.4 * k, y - (5 - Math.abs(i)) * k], [x + i * 3.6 * k + 2.6 * k, y + 3 * k]], PINK, () => 0.5 - Math.abs(i) * 0.4); b.oval(x, y - 2 * k, 1.6 * k, 2.6 * k, YELLOW, () => 1); }
      b.each((x, y) => Math.abs(y - 68 + 12 * Math.sin(Math.max(0, Math.min(1, (x - 30) / 60)) * Math.PI)) < 1.8 && x > 26 && x < 94, RED, () => 0.4); for (let x = 34; x < 92; x += 8) b.rect(x, Math.round(61 - 12 * Math.sin((x - 30) / 60 * Math.PI)), x + 1, Math.round(68 - 12 * Math.sin((x - 30) / 60 * Math.PI)), RED);
      return b.each((x, y) => Math.abs(y - 61 + 12 * Math.sin(Math.max(0, Math.min(1, (x - 30) / 60)) * Math.PI)) < 0.9 && x > 30 && x < 90, RED);
    } },
    { name: 'Hummingbird', fine: true, slots: 10, columns: 5, mix: 16, seed: 4, hidden: 0.06, roped: 0.05, mood: 'butterflies', sky: ['#133c3c', '#6a9a5a'], paint: () => {
      const b = board(SKY, (x, y) => fade(0, 120, -0.6, 0.9)(x, y) + Math.sin(x * 0.1) * Math.sin(y * 0.08) * 0.2, 120);
      const leaf = (x, y, a, len, w, c, l = 0) => { const p = Math.cos(a), q = Math.sin(a); b.each((m, n) => { const u = (m - x) * p + (n - y) * q, v = -(m - x) * q + (n - y) * p; return u > 0 && u < len && Math.abs(v) < Math.sin(u / len * Math.PI) * w; }, c, (m, n) => { const u = (m - x) * p + (n - y) * q, v = -(m - x) * q + (n - y) * p; return Math.abs(v) < 0.8 ? -0.8 : l + 0.3 + Math.sin((u - Math.abs(v)) * 0.8) * 0.4; }); };
      b.line(116, 0, 104, 120, 1.8, BROWN); for (const [x, y, a] of [[112, 22, 2.6], [110, 50, 0.4], [108, 66, 2.9], [106, 98, 2.7], [106, 108, -0.5], [114, 8, 0.6]]) leaf(x, y, a, 30, 7, GREEN);
      for (const [x, y] of [[92, 36], [88, 84]]) { b.line(x + 6, y, 110, y - 10, 1, GREEN).shape([[x + 8, y - 3], [x - 8, y - 11], [x - 12, y], [x - 8, y + 11], [x + 8, y + 3]], RED, (p, q) => 0.6 - Math.abs(q - y) / 8 + (p - x) / 30).oval(x - 9, y, 3.6, 10.6, PINK).oval(x - 9, y, 1.8, 7, RED, () => -0.9).line(x - 9, y, x - 16, y + 1, 0.8, YELLOW); }
      for (const [a, l] of [[-2.25, 46], [-2.0, 50], [-1.75, 48], [-1.5, 42]]) leaf(46, 52, a, l, 6.5, PURPLE, -0.1); // the raised wing
      for (const [a, l] of [[2.2, 34], [2.42, 36], [2.64, 32]]) leaf(34, 72, a, l, 4.6, BLUE); // tail
      b.each((m, n) => { const u = (m - 42) * 0.77 - (n - 60) * 0.64, v = (m - 42) * 0.64 + (n - 60) * 0.77; return (u / 23) ** 2 + (v / 11.5) ** 2 <= 1; }, TEAL, (m, n) => ball(38, 54, 18)(m, n) + ((m + n * 2) % 5 < 2 ? -0.35 : 0.2));
      b.each((m, n) => { const u = (m - 46) * 0.77 - (n - 65) * 0.64, v = (m - 46) * 0.64 + (n - 65) * 0.77; return (u / 18) ** 2 + (v / 7) ** 2 <= 1; }, CREAM).oval(61, 41, 10, 9, TEAL).oval(63, 47, 7, 5, PINK, (x, y) => ((x + y) % 3 ? 0.5 : -0.5)).line(69, 39, 84, 36, 1, MIDNIGHT).oval(64, 38, 2.2, 2.2, MIDNIGHT, () => -1).oval(63.4, 37.4, 0.8, 0.8, CREAM);
      for (const [a, l] of [[-0.2 - 2.6, 34], [-2.55, 38]]) leaf(44, 58, a, l, 5.5, BLUE, 0.2);
      for (const [x, y, c] of [[12, 104, YELLOW], [30, 112, PINK], [50, 106, YELLOW], [70, 114, PINK]]) { b.line(x, y, x, 120, 0.9, GREEN); for (let i = 0; i < 6; i++) b.oval(x + Math.cos(i * 1.047) * 4, y + Math.sin(i * 1.047) * 4, 2.8, 2.8, c); b.oval(x, y, 2, 2, ORANGE); }
      return b;
    } },
    { name: 'Desert night', fine: true, slots: 10, columns: 5, mix: 16, seed: 2, hidden: 0.08, mood: 'stars', sky: ['#0d1234', '#8a4a3a'], paint: () => {
      const b = board(MIDNIGHT, fade(0, 70, -0.8, 0.9), 120).each((x, y) => y > 46 + Math.sin(x * 0.05) * 5, PURPLE, fade(44, 74, -0.5, 0.8)).oval(92, 22, 12, 12, CREAM).oval(97, 19, 10.5, 10.5, MIDNIGHT, fade(0, 70, -0.8, 0.9));
      for (const [x, y] of [[8, 10], [20, 26], [34, 8], [48, 20], [60, 6], [72, 30], [112, 44], [108, 6], [12, 42], [40, 36]]) b.each((p, q) => Math.abs(p - x) + Math.abs(q - y) <= 1.6, CREAM, () => 1);
      const brick = (x, y) => (y % 4 === 0 || (x + (y >> 2) * 3) % 7 === 0 ? -0.35 : 0.15);
      for (const [x, y, r] of [[36, 32, 44], [80, 48, 28], [104, 56, 20]]) b.shape([[x, y], [x + r, y + r + 2], [x - r, y + r + 2]], ORANGE, (p, q) => brick(p, q) + 0.5).shape([[x, y], [x + r, y + r + 2], [x + r * 0.25, y + r + 2]], BROWN, brick);
      b.each((x, y) => y >= 74 + Math.sin(x * 0.06) * 4, YELLOW, (x, y) => Math.sin(y * 0.9 + Math.sin(x * 0.12) * 3) * 0.45 + 0.1).each((x, y) => y >= 92 + Math.sin(x * 0.05 + 2) * 6, ORANGE, (x, y) => Math.sin(y * 0.8 + Math.sin(x * 0.1) * 3) * 0.5);
      const camel = (x, y, k, c) => { b.oval(x, y, 10 * k, 5.4 * k, BROWN).oval(x - 1 * k, y - 6 * k, 4.4 * k, 4.4 * k, BROWN).line(x + 9 * k, y, x + 14 * k, y - 9 * k, 1.9 * k, BROWN).oval(x + 16 * k, y - 10 * k, 3.6 * k, 2.1 * k, BROWN).line(x - 9 * k, y - 1, x - 11 * k, y + 5 * k, 0.6, BROWN); for (const d of [-7, -4, 4, 7]) b.line(x + d * k, y + 2 * k, x + d * k, y + 15 * k, 1.1 * k, BROWN); b.rect(Math.round(x - 5 * k), Math.round(y - 5 * k), Math.round(x + 4 * k), Math.round(y + 2 * k), c, (p) => (p % 3 ? 0.4 : -0.7)); };
      camel(28, 82, 1, RED); camel(60, 84, 1, TEAL); camel(92, 81, 1, RED);
      b.oval(96, 114, 17, 4.6, TEAL, waves).line(74, 114, 77, 104, 1.5, BROWN).line(77, 104, 76, 106, 1.5, BROWN).line(18, 116, 14, 104, 1.5, BROWN); for (const a of [-2.9, -2.3, -1.6, -0.9, -0.3]) for (const x of [14, 77]) b.line(x, 105, x + Math.cos(a) * 11, 105 + Math.sin(a) * 4 + 1.5, 1.3, GREEN);
      return b;
    } },
    { name: 'Waterfall', fine: true, slots: 11, columns: 5, mix: 9, seed: 3, hidden: 0.06, ice: [[4, 4, 20, 16, 10]], mood: 'butterflies', sky: ['#123a4a', '#5f9a7a'], paint: () => {
      const rock = (x, y) => Math.sin(x * 0.5 + Math.sin(y * 0.3) * 2) * 0.45 + (y % 11 < 2 ? -0.5 : 0.1), b = board(SKY, fade(0, 50), 120).cloud(24, 12, 1.5).cloud(98, 10, 1.3);
      b.shape([[-1, 120], [-1, 26], [14, 20], [34, 30], [46, 28], [48, 120]], BROWN, rock).shape([[72, 120], [74, 28], [88, 30], [104, 18], [121, 24], [121, 120]], BROWN, rock);
      b.each((x, y) => y >= 28 && y <= 92 && x >= 44 - Math.sin(y * 0.1) * 2 && x <= 76 + Math.sin(y * 0.13) * 2, BLUE, (x) => Math.sin(x * 1.1) * 0.6 + 0.2).each((x, y) => y >= 28 && y <= 92 && x >= 45 && x <= 75 && Math.sin(x * 0.62 + Math.sin(y * 0.05)) > 0.55, CREAM, (x, y) => Math.sin(y * 0.7 + x) * 0.5 + 0.4);
      b.each((x, y) => y <= 34 + Math.sin(x * 0.45) * 3 && ((x < 46 && y >= 24 + Math.sin(x * 0.16) * 4) || (x > 74 && y >= 22 + Math.sin(x * 0.16) * 4)), GREEN, (x, y) => Math.sin(x * 0.9) * Math.sin(y * 1.1) * 0.8);
      for (const [x, y, r] of [[8, 54, 9], [30, 62, 8], [92, 52, 9], [113, 66, 9], [14, 84, 9], [104, 88, 9], [34, 88, 6], [84, 78, 6]]) b.oval(x, y, r, r * 0.6, GREEN, (p, q) => Math.sin(p * 0.9) * Math.sin(q * 1.1) * 0.8);
      for (let i = 0; i < 9; i++) b.oval(42 + i * 4.5, 92 + Math.sin(i * 2) * 1.5, 4.4, 3.8, CREAM); b.each((x, y) => y >= 94 + Math.sin(x * 0.2), TEAL, waves).each((x, y) => y >= 94 && Math.abs(x - 60) < 28 - (y - 94) * 0.8 && (y + (x >> 3)) % 5 === 0, CREAM);
      ['RED', 'ORANGE', 'YELLOW', 'PURPLE'].forEach((n, i) => { const c = [RED, ORANGE, YELLOW, PURPLE][i]; b.each((x, y) => y < 90 && Math.abs(Math.hypot(x - 60, y - 100) - 46 + i * 2.6) < 1.3, c, () => 0.6); });
      for (const [x, y, c] of [[10, 108, PINK], [20, 114, PINK], [104, 110, PINK], [114, 104, PINK], [94, 116, PINK]]) b.oval(x, y + 2, 7, 3.4, GREEN).oval(x, y, 3.8, 3, c).oval(x, y - 0.6, 1.5, 1.3, YELLOW);
      return b;
    } },
  ];

  // The order they are played in, easiest first: [position in defs, seconds a careful player takes at Normal speed].
  // Sorted by how often the pretend player wins 60 games (100% for Sunset, 30% for Night owl).
  const path = [
    [0, 102], [1, 107], [15, 160], [3, 153], [2, 111], [4, 163],
    [31, 200], [32, 135], [38, 167], [27, 166], [30, 177], [6, 127],
    [14, 176], [29, 170], [5, 199], [33, 258], [22, 233], [47, 548],
    [13, 168], [28, 172], [37, 201], [12, 186], [10, 173], [17, 184],
    [24, 186], [19, 392], [7, 251], [21, 241], [26, 157], [23, 270],
    [9, 282], [46, 357], [18, 358], [42, 255], [44, 236], [8, 258],
    [20, 446], [34, 223], [39, 256], [41, 272], [36, 464], [43, 250],
    [40, 377], [16, 213], [45, 399], [35, 188], [25, 221], [11, 231],
    // The second trail, added 2 January 2027 (95% for Giraffe, 32% for Treehouse).
    [62, 175], [54, 181], [48, 121], [49, 159], [50, 133], [69, 534],
    [59, 167], [52, 244], [55, 202], [58, 162], [51, 191], [67, 405],
    [70, 311], [53, 132], [68, 390], [57, 159], [65, 209], [61, 265],
    [56, 258], [71, 441], [60, 203], [64, 168], [66, 330], [63, 366],
  ];
  // For timed play: twice the careful player's time at the start, shrinking to one and a half times by the end.
  const FIRST = 48, trails = [path.slice(0, FIRST), path.slice(FIRST)]; // the newer pictures open separately from the first 48
  const limit = i => { const t = trails.find(t => t.some(p => p[0] === i)), k = t.findIndex(p => p[0] === i); return Math.ceil(t[k][1] * (2 - 0.5 * k / (t.length - 1)) / 15) * 15; };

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
    const rnd = random(seed * 7919), { px, lum } = def.paint(), N = Math.sqrt(px.length), per = BUCKET * (N / 80) ** 2;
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
      const list = depths[c], n = Math.max(1, Math.round(list.length / per));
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
    // Rope together side-by-side buckets, never the first row and never a padlocked or "?" one.
    if (def.roped) for (let row = 1; row < columns[0].length; row++) for (let c = 0; c < def.columns - 1; c++) {
      const a = columns[c][row], b = columns[c + 1][row];
      if (!a || !b || a.lock || b.lock || a.hidden || b.hidden || a.rope || rnd() >= def.roped) continue;
      a.rope = b.rope = a.id + 1; a.mate = c + 1; b.mate = c;
    }
    const ice = (def.ice || []).map(([x0, y0, x1, y1, melt]) => ({ x0, y0, x1, y1, melt }));
    for (const b of ice) for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) grid[y * N + x] |= 128;
    return { name: def.name, slots: def.slots, grid, columns, ice };
  }

  const api = { defs, path: path.map(p => p[0]), trails: trails.map(t => t.map(p => p[0])), limit, build, random };
  if (typeof module !== 'undefined') module.exports = api; else root.Levels = api;
})(this);
