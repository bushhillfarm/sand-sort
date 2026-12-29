// Soft sounds, made on the spot (no sound files). Silent unless the player turns sound on.
(function () {
  let ac, out, sandGain, on = false, soft = false;
  const NOTES = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880]; // these always sound well together
  function setUp() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC(); out = ac.createGain(); out.gain.value = soft ? 0.22 : 0.5; out.connect(ac.destination);
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = ac.createBufferSource(), band = ac.createBiquadFilter();
    hiss.buffer = buf; hiss.loop = true; band.type = 'bandpass'; band.frequency.value = 3200; band.Q.value = 0.6;
    sandGain = ac.createGain(); sandGain.gain.value = 0;
    hiss.connect(band).connect(sandGain).connect(out); hiss.start();
    return true;
  }
  function note(freq, when = 0, length = 0.5, loud = 0.2, type = 'sine', slideTo) {
    if (!on || !ac) return;
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(out); o.start(t); o.stop(t + length + 0.05);
  }
  window.Sound = {
    set(v) { on = v; if (on && !ac && !setUp()) on = false; if (ac) on ? ac.resume() : ac.suspend(); },
    soft(v) { soft = v; if (out) out.gain.value = soft ? 0.22 : 0.5; }, // quieter with the night light on
    wake() { if (on && ac && ac.state !== 'running') ac.resume(); }, // phones only allow sound after a touch
    rest() { if (ac) ac.suspend(); },
    sand(amount) { if (on && ac) sandGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.02), ac.currentTime, 0.06); },
    drop() { note(330, 0, 0.13, 0.22, 'sine', 170); },
    fill(run) { const n = NOTES[Math.min(NOTES.length - 1, run + 2)]; note(n, 0, 0.7, 0.18, 'triangle'); note(n * 2, 0.03, 0.5, 0.06); },
    unlock() { note(880, 0, 0.12, 0.1, 'triangle'); note(1174.7, 0.09, 0.3, 0.1, 'triangle'); },
    melt() { [1568, 1318.5, 1760].forEach((f, i) => note(f, i * 0.07, 0.45, 0.07, 'triangle')); },
    no() { note(150, 0, 0.14, 0.18); },
    stuck() { note(294, 0, 0.4, 0.14); note(220, 0.22, 0.7, 0.14); },
    win() { [0, 2, 3, 5, 7, 8, 9].forEach((n, i) => note(NOTES[n], i * 0.13, 1.1, 0.16, 'triangle')); },
  };
})();
