// The living background: light from the picture, northern lights, and drifting snow, petals, fireflies and so on.
// Purely decorative. Movement is measured in time passed, so it is smooth on any screen.
(function () {
  const L = window.Levels, back = document.getElementById('back'), air = document.getElementById('air');
  const a = air.getContext('2d'), between = (p, q) => p + Math.random() * (q - p);
  const step1 = document.createElement('canvas'), step2 = document.createElement('canvas');
  step1.width = step1.height = 24; step2.width = step2.height = 12;
  let w = 1, h = 1, mood = 'motes', bits = [], meteor = null, sky = ['#111', '#222'];

  // Soft round glows, one per colour, drawn once and reused.
  const glows = {};
  function glow(colour) {
    if (glows[colour]) return glows[colour];
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const x = c.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, colour); g.addColorStop(0.25, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalAlpha = 0.9; x.fillStyle = g; x.fillRect(0, 0, 48, 48);
    return (glows[colour] = c);
  }
  function curtain(colour) { // one upright strip of northern lights
    const c = document.createElement('canvas'); c.width = 1; c.height = 64;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.75, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 1, 64); return c;
  }
  const curtains = [curtain('rgba(80,240,190,.5)'), curtain('rgba(150,110,240,.45)')];

  function paintBack(seed) {
    const c = back.getContext('2d'), rnd = L.random(seed + 5);
    back.width = w; back.height = h;
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,248,225,${0.1 + rnd() * 0.45})`; c.beginPath(); c.arc(rnd() * w, rnd() * h * 0.7, 0.5 + rnd() * 1.1, 0, 7); c.fill(); }
    for (let d = 0; d < 4; d++) { // dunes, each with a thin moonlit edge
      const base = h * (0.66 + d * 0.09), p = rnd() * 6, wide = Math.max(w, 500);
      const ridge = x => base + Math.sin(x / wide * (5 + d) + p) * h * 0.035 + Math.sin(x / wide * 11 + p * 2) * h * 0.012;
      c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, ridge(x)); c.lineTo(w, h); c.closePath();
      const s = c.createLinearGradient(0, base - h * 0.05, 0, base + h * 0.2); s.addColorStop(0, `rgba(12,20,34,${0.16 + d * 0.05})`); s.addColorStop(1, `rgba(8,14,24,${0.32 + d * 0.06})`);
      c.fillStyle = s; c.fill();
      c.beginPath(); for (let x = 0; x <= w + 8; x += 8) x ? c.lineTo(x, ridge(x)) : c.moveTo(x, ridge(x)); c.strokeStyle = 'rgba(255,240,210,.10)'; c.lineWidth = 1.2; c.stroke();
    }
  }

  const COUNT = { snow: 60, petals: 20, fireflies: 22, bubbles: 24, motes: 30, stars: 26, leaves: 20, lanterns: 13, butterflies: 9 };
  function fresh(anywhere) {
    const b = { x: between(0, w), y: between(0, h), s: between(0.5, 1), p: between(0, 7), v: between(0.6, 1.4) };
    if (!anywhere) { if (mood === 'bubbles' || mood === 'motes' || mood === 'lanterns') b.y = h + 18; else if (mood !== 'fireflies' && mood !== 'stars' && mood !== 'butterflies') b.y = -12; }
    return b;
  }
  function moveAndDraw(b, t, go) { // go: how much time has passed, in 30ths of a second
    if (mood === 'snow') {
      b.y += b.v * 0.8 * go; b.x += Math.sin(t / 60 + b.p) * 0.35 * go;
      a.globalAlpha = 0.25 + b.s * 0.45; a.fillStyle = '#fff'; a.beginPath(); a.arc(b.x, b.y, b.s * 2.2, 0, 7); a.fill();
    } else if (mood === 'petals') {
      b.y += b.v * 0.7 * go; b.x += (Math.sin(t / 50 + b.p) * 0.8 + 0.25) * go;
      a.save(); a.translate(b.x, b.y); a.rotate(t / 60 * b.v + b.p); a.globalAlpha = 0.65; a.fillStyle = b.s > 0.75 ? '#f7a8c4' : '#ffd3e0';
      a.beginPath(); a.ellipse(0, 0, 5.5 * b.s, 3 * b.s * (0.35 + 0.65 * Math.abs(Math.sin(t / 40 + b.p))), 0, 0, 7); a.fill(); a.restore();
    } else if (mood === 'bubbles') {
      b.y -= b.v * 0.7 * go; b.x += Math.sin(t / 40 + b.p) * 0.4 * go;
      a.globalAlpha = 0.4; a.strokeStyle = '#c8f3ff'; a.lineWidth = 1; a.beginPath(); a.arc(b.x, b.y, b.s * 6, 0, 7); a.stroke();
      a.globalAlpha = 0.6; a.fillStyle = '#fff'; a.beginPath(); a.arc(b.x - b.s * 2, b.y - b.s * 2, b.s * 1.1, 0, 7); a.fill();
    } else if (mood === 'leaves') {
      b.y += b.v * 0.8 * go; b.x += (Math.sin(t / 45 + b.p) * 1.1 + 0.2) * go; const r = 7 * b.s;
      a.save(); a.translate(b.x, b.y); a.rotate(Math.sin(t / 45 + b.p) * 0.9 + b.p); a.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t / 55 + b.p))); a.globalAlpha = 0.7; a.fillStyle = ['#e0913a', '#c8553a', '#e6bd4e'][Math.floor(b.p * 10) % 3];
      a.beginPath(); a.moveTo(-r, 0); a.quadraticCurveTo(0, -r * 0.8, r, 0); a.quadraticCurveTo(0, r * 0.8, -r, 0); a.fill(); a.strokeStyle = 'rgba(70,30,10,.5)'; a.lineWidth = 0.8; a.beginPath(); a.moveTo(-r * 1.3, 0); a.lineTo(r * 0.7, 0); a.stroke(); a.restore();
    } else if (mood === 'lanterns') {
      b.y -= b.v * 0.35 * go; b.x += Math.sin(t / 90 + b.p) * 0.3 * go; const r = 7 * b.s, lit = 0.7 + 0.2 * Math.sin(t / 14 * b.v + b.p);
      a.globalAlpha = lit * 0.6; a.drawImage(glow('#ffb45e'), b.x - r * 3.2, b.y - r * 3.2, r * 6.4, r * 6.4);
      a.globalAlpha = lit; a.fillStyle = '#ffcf87'; a.beginPath(); a.moveTo(b.x - r * 0.7, b.y - r); a.quadraticCurveTo(b.x, b.y - r * 1.5, b.x + r * 0.7, b.y - r); a.lineTo(b.x + r * 0.5, b.y + r * 0.8); a.lineTo(b.x - r * 0.5, b.y + r * 0.8); a.fill();
    } else if (mood === 'butterflies') {
      b.x += (Math.sin(t / 80 * b.v + b.p) * 0.9 + 0.25) * go; b.y += Math.cos(t / 60 * b.v + b.p * 2) * 0.7 * go; const r = 6 * b.s, flap = 0.25 + 0.75 * Math.abs(Math.sin(t / 9 * b.v + b.p));
      a.save(); a.translate(b.x, b.y); a.rotate(Math.sin(t / 50 + b.p) * 0.4); a.globalAlpha = 0.75; a.fillStyle = ['#f7b6d2', '#ffd98a', '#a9def2'][Math.floor(b.p * 10) % 3];
      for (const q of [-1, 1]) { a.beginPath(); a.ellipse(q * r * 0.6 * flap, -r * 0.3, r * 0.65 * flap, r * 0.7, q * 0.4, 0, 7); a.ellipse(q * r * 0.45 * flap, r * 0.5, r * 0.45 * flap, r * 0.5, 0, 0, 7); a.fill(); }
      a.fillStyle = '#3a2a22'; a.fillRect(-0.6, -r * 0.7, 1.2, r * 1.5); a.restore();
    } else if (mood === 'stars') {
      a.globalAlpha = 0.15 + 0.75 * Math.max(0, Math.sin(t / 55 * b.v + b.p)); const r = 7 * b.s; a.drawImage(glow('#fff6d8'), b.x - r, b.y * 0.75 - r, r * 2, r * 2);
    } else { // fireflies and golden motes
      const fly = mood === 'fireflies';
      b.x += Math.sin(t / 70 * b.v + b.p) * (fly ? 0.7 : 0.25) * go; b.y += (fly ? Math.cos(t / 90 * b.v + b.p * 2) * 0.5 : -b.v * 0.3) * go;
      const r = (fly ? 11 : 6) * b.s; a.globalAlpha = (fly ? 0.75 : 0.5) * (0.25 + 0.75 * Math.max(0, Math.sin(t / 45 * b.v + b.p)));
      a.drawImage(glow(fly ? '#e9f77a' : '#ffd98a'), b.x - r, b.y - r, r * 2, r * 2);
    }
    if (b.y > h + 20 || b.y < -20 || b.x < -30 || b.x > w + 30) Object.assign(b, fresh(false));
  }

  let last = 0, shownSeed = null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  window.Scene = {
    glow,
    set(level, seed) { // level: { mood, sky }
      if (shownSeed !== null && shownSeed !== seed && !reduced.matches) { // a new picture: the old background melts away
        const old = document.createElement('canvas'); old.className = 'old'; old.width = back.width; old.height = back.height;
        old.getContext('2d').drawImage(back, 0, 0); back.after(old); setTimeout(() => old.remove(), 1300);
      }
      shownSeed = seed;
      sky = level.sky; mood = level.mood || 'motes'; w = innerWidth; h = innerHeight; air.width = w; air.height = h;
      paintBack(seed); bits = Array.from({ length: COUNT[mood] }, () => fresh(true)); meteor = null;
    },
    // sand: the picture's canvas. box: where it is on screen. bright: 0 to 1. still: no movement. lite: light from the picture only.
    draw(t, sand, box, bright, still, lite) {
      const go = still ? 0 : Math.max(0, Math.min(4, (t - last) / 2)); last = t;
      a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.clearRect(0, 0, w, h);
      const c1 = step1.getContext('2d'), c2 = step2.getContext('2d');
      c1.clearRect(0, 0, 24, 24); c1.drawImage(sand, 0, 0, 24, 24); c2.clearRect(0, 0, 12, 12); c2.drawImage(step1, 0, 0, 24, 24, 3, 3, 6, 6);
      a.globalCompositeOperation = 'lighter'; a.imageSmoothingQuality = 'high'; a.globalAlpha = bright * (0.55 + (still ? 0 : 0.07 * Math.sin(t / 80)));
      a.drawImage(step2, box.x - box.w * 0.5, box.y - box.w * 0.5, box.w * 2, box.w * 2);
      if (lite) return;
      for (let i = 0; i < 3; i++) { // soft mist drifting over the dunes
        const mw = Math.max(w, 500) * 0.9, x = ((t * (0.12 + i * 0.05) + i * 390) % (w + mw)) - mw; a.globalAlpha = 0.07; a.drawImage(glow('#dfe8ff'), x, h * (0.6 + i * 0.1), mw, h * 0.2);
      }
      if (mood === 'snow' || mood === 'stars') { // northern lights
        const n = Math.ceil(w / 6);
        for (let k = 0; k < 2; k++) for (let i = 0; i <= n; i++) {
          const x = i * 6, q = x / Math.max(w, 420), y = h * (0.02 + k * 0.07) + Math.sin(q * 5 + t / 260 + k * 2) * h * 0.04 + Math.sin(q * 13 - t / 190) * h * 0.012;
          a.globalAlpha = bright * (0.32 + 0.3 * Math.sin(q * 17 + t / 120 + k) * Math.sin(q * 7 - t / 230)); a.drawImage(curtains[k], x, y, 6, h * 0.3);
        }
      }
      a.globalCompositeOperation = ['petals', 'snow', 'bubbles', 'leaves', 'butterflies'].includes(mood) ? 'source-over' : 'lighter';
      for (const b of bits) moveAndDraw(b, t, go);
      if ((mood === 'stars' || mood === 'snow') && !still) { // now and then, a shooting star
        if (!meteor && Math.random() < 0.0025 * go) meteor = { x: between(0, w * 0.7), y: between(0, h * 0.25), t: 0 };
        if (meteor) {
          const m = meteor, x = m.x + m.t * 7, y = m.y + m.t * 3, g = a.createLinearGradient(x - 90, y - 39, x, y);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, '#fff'); a.globalAlpha = Math.sin(Math.min(1, m.t / 45) * Math.PI) * 0.8; a.strokeStyle = g; a.lineWidth = 1.8;
          a.beginPath(); a.moveTo(x - 90, y - 39); a.lineTo(x, y); a.stroke(); if ((m.t += go) > 45) meteor = null;
        }
      }
    },
  };
})();
