(() => {
  if (window.PW_AUDIO) return;

  const MUTE_KEY = 'pw_audio_muted';
  let muted = false;
  try {
    muted = sessionStorage.getItem(MUTE_KEY) === '1';
  } catch {}

  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let pillEl = null;
  const muteCallbacks = new Set();

  // Continuous loop handles
  let vfTimer = null;
  let vfWant = false;
  let seismicNode = null;
  let seismicLevel = 0;
  let bhDrone = null;
  let bhWant = false;
  let bhSpin = 0;
  let hypoxiaTimer = null;
  let hypoxiaWant = false;
  let engineNode = null;
  let engineWant = false;
  let engineRpm01 = 0.35;

  function ensureContext(fromGesture = false) {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.72;
        master.connect(comp);
        comp.connect(ctx.destination);
      } catch {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended' && fromGesture) {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function readyCtx() {
    const c = ensureContext(false);
    if (!c || c.state !== 'running' || muted) return null;
    return c;
  }

  function getNoiseBuffer(c) {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
    const len = Math.floor(c.sampleRate * 2.0);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      ch[i] = white * 0.65 + last * 1.1;
    }
    noiseBuf = buf;
    return noiseBuf;
  }

  function updateLoops() {
    if (muted || !ctx || ctx.state !== 'running') {
      stopAllLoops();
      return;
    }
    if (vfWant && !vfTimer) startVfTimer();
    if (!vfWant && vfTimer) { clearInterval(vfTimer); vfTimer = null; }

    if (seismicLevel > 0.01) ensureSeismicRunning();
    else stopSeismic();

    if (bhWant) ensureBhDrone();
    else stopBhDrone();

    if (hypoxiaWant && !hypoxiaTimer) startHypoxiaTimer();
    if (!hypoxiaWant && hypoxiaTimer) { clearInterval(hypoxiaTimer); hypoxiaTimer = null; }

    if (engineWant) ensureEngineRunning();
    else stopEngine();
  }

  function stopAllLoops() {
    if (vfTimer) { clearInterval(vfTimer); vfTimer = null; }
    if (hypoxiaTimer) { clearInterval(hypoxiaTimer); hypoxiaTimer = null; }
    stopSeismic();
    stopBhDrone();
    stopEngine();
  }

  function onFirstGesture() {
    const c = ensureContext(true);
    if (c) {
      setTimeout(updateLoops, 40);
    }
  }
  window.addEventListener('pointerdown', onFirstGesture, { passive: true, capture: true });
  window.addEventListener('touchstart', onFirstGesture, { passive: true, capture: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true, capture: true });

  // -------------------- Continuous Synthesizers --------------------
  function startVfTimer() {
    if (vfTimer) return;
    vfTimer = setInterval(() => {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(1040, now);
      o.frequency.setValueAtTime(880, now + 0.09);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.2);
    }, 520);
  }

  function ensureSeismicRunning() {
    const c = readyCtx();
    if (!c) return;
    if (!seismicNode) {
      const src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 110;
      filter.Q.value = 2.4;
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      src.connect(filter).connect(gain).connect(master);
      src.start();
      seismicNode = { src, filter, gain };
    }
    const now = c.currentTime;
    const amp = Math.min(0.45, seismicLevel * 0.42);
    seismicNode.filter.frequency.setTargetAtTime(75 + seismicLevel * 145, now, 0.08);
    seismicNode.gain.gain.setTargetAtTime(amp, now, 0.08);
  }

  function stopSeismic() {
    if (!seismicNode) return;
    try { seismicNode.src.stop(); seismicNode.gain.disconnect(); } catch {}
    seismicNode = null;
  }

  function ensureBhDrone() {
    const c = readyCtx();
    if (!c) return;
    if (!bhDrone) {
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const filter = c.createBiquadFilter();
      const gain = c.createGain();
      o1.type = 'sawtooth';
      o2.type = 'sine';
      o1.frequency.value = 52;
      o2.frequency.value = 104.5;
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      gain.gain.value = 0.045;
      o1.connect(filter);
      o2.connect(filter);
      filter.connect(gain).connect(master);
      o1.start();
      o2.start();
      bhDrone = { o1, o2, filter, gain };
    }
    const now = c.currentTime;
    bhDrone.o1.frequency.setTargetAtTime(48 + bhSpin * 16, now, 0.15);
    bhDrone.o2.frequency.setTargetAtTime(96 + bhSpin * 38, now, 0.15);
    bhDrone.filter.frequency.setTargetAtTime(160 + bhSpin * 260, now, 0.15);
  }

  function stopBhDrone() {
    if (!bhDrone) return;
    try { bhDrone.o1.stop(); bhDrone.o2.stop(); bhDrone.gain.disconnect(); } catch {}
    bhDrone = null;
  }

  function startHypoxiaTimer() {
    if (hypoxiaTimer) return;
    hypoxiaTimer = setInterval(() => {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(340, now);
      o.frequency.exponentialRampToValueAtTime(220, now + 0.18);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.22);
    }, 900);
  }

  function ensureEngineRunning() {
    const c = readyCtx();
    if (!c) return;
    if (!engineNode) {
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const bp = c.createBiquadFilter();
      const g = c.createGain();
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      bp.type = 'lowpass';
      bp.Q.value = 2.0;
      g.gain.value = 0.032;
      o1.connect(bp);
      o2.connect(bp);
      bp.connect(g).connect(master);
      o1.start();
      o2.start();
      engineNode = { o1, o2, bp, g };
    }
    const now = c.currentTime;
    const freq = 68 + engineRpm01 * 210;
    engineNode.o1.frequency.setTargetAtTime(freq, now, 0.05);
    engineNode.o2.frequency.setTargetAtTime(freq * 1.5, now, 0.05);
    engineNode.bp.frequency.setTargetAtTime(220 + engineRpm01 * 680, now, 0.05);
  }

  function stopEngine() {
    if (!engineNode) return;
    try { engineNode.o1.stop(); engineNode.o2.stop(); engineNode.g.disconnect(); } catch {}
    engineNode = null;
  }

  // -------------------- One-Shot Domain Sounds --------------------
  const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  const API = {
    get muted() { return muted; },
    isReady() { return !!(ctx && ctx.state === 'running' && !muted); },
    unlock() { return ensureContext(true); },
    onMuteChange(cb) {
      muteCallbacks.add(cb);
      return () => muteCallbacks.delete(cb);
    },
    setMuted(next) {
      muted = !!next;
      try { sessionStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
      if (!muted) ensureContext(true);
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.03);
      }
      if (muted) stopAllLoops();
      else setTimeout(updateLoops, 40);
      syncPillUI();
      muteCallbacks.forEach((cb) => { try { cb(muted); } catch {} });
    },

    // 1. Heartbeat S1 (Lub) & S2 (Dub) + ECG + Defib
    heartLub(strength = 1.0) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(92, now);
      o.frequency.exponentialRampToValueAtTime(38, now + 0.11);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.min(0.62, 0.44 * strength), now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.15);
    },

    heartDub(strength = 1.0) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(128, now);
      o.frequency.exponentialRampToValueAtTime(48, now + 0.075);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.min(0.5, 0.34 * strength), now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.11);
    },

    ecgBeep(hz = 880) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.08);
    },

    setVfAlarm(on) {
      vfWant = !!on;
      updateLoops();
    },

    defibCharge() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(340, now);
      o.frequency.exponentialRampToValueAtTime(1650, now + 0.72);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      g.gain.setValueAtTime(0.02, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
      o.connect(lp).connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.78);
    },

    defibShock() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.Q.value = 1.2;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.55, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp).connect(ng).connect(master);
      src.start(now);
      src.stop(now + 0.24);

      const o = c.createOscillator();
      const og = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(160, now);
      o.frequency.exponentialRampToValueAtTime(42, now + 0.22);
      og.gain.setValueAtTime(0.42, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      o.connect(og).connect(master);
      o.start(now);
      o.stop(now + 0.26);
    },

    // 2. Earthquake City
    setSeismicIntensity(gLevel) {
      seismicLevel = Math.max(0, Math.min(1, Number(gLevel) || 0));
      updateLoops();
    },

    buildingCreak() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(195 + Math.random() * 60, now);
      o.frequency.linearRampToValueAtTime(125, now + 0.28);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 4;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      o.connect(bp).connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.32);
    },

    buildingCollapse() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, now);
      lp.frequency.exponentialRampToValueAtTime(120, now + 0.85);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.55, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      src.connect(lp).connect(ng).connect(master);
      src.start(now);
      src.stop(now + 0.92);

      const sub = c.createOscillator();
      const sg = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(85, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.55);
      sg.gain.setValueAtTime(0.45, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      sub.connect(sg).connect(master);
      sub.start(now);
      sub.stop(now + 0.62);
    },

    damperHum(on) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(on ? 180 : 240, now);
      o.frequency.exponentialRampToValueAtTime(on ? 320 : 120, now + 0.16);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.2);
    },

    // 3. Black Hole & Stereo Clock Dilation
    setBlackHoleDrone(on, spin = 0) {
      bhWant = !!on;
      bhSpin = Math.max(0, Math.min(1, Number(spin) || 0));
      updateLoops();
    },

    clockTick(pan = 0, pitchHz = 1200, gainAmt = 0.16) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(pitchHz, now);
      o.frequency.exponentialRampToValueAtTime(pitchHz * 0.45, now + 0.032);
      g.gain.setValueAtTime(gainAmt, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      if (typeof c.createStereoPanner === 'function') {
        const panner = c.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        o.connect(g).connect(panner).connect(master);
      } else {
        o.connect(g).connect(master);
      }
      o.start(now);
      o.stop(now + 0.05);
    },

    // 4. Optics & Prism
    prismChime(hue01 = 0.5) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const base = 440 + Math.max(0, Math.min(1, hue01)) * 660;
      [1, 1.5].forEach((mult, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.value = base * mult;
        g.gain.setValueAtTime(0.0001, now + i * 0.025);
        g.gain.linearRampToValueAtTime(0.11 / (i + 1), now + i * 0.025 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.025 + 0.34);
        o.connect(g).connect(master);
        o.start(now + i * 0.025);
        o.stop(now + i * 0.025 + 0.36);
      });
    },

    laserPulse() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(920, now);
      o.frequency.exponentialRampToValueAtTime(480, now + 0.09);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.11);
    },

    opticSnap() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1400, now);
      o.frequency.exponentialRampToValueAtTime(620, now + 0.025);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.04);
    },

    // 5. Mitochondrion Bio-Energy
    atpClick(rate = 1) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      const pitch = 740 + Math.min(400, rate * 35);
      o.frequency.setValueAtTime(pitch, now);
      o.frequency.exponentialRampToValueAtTime(pitch * 1.28, now + 0.055);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.09);
    },

    motorStep() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(240, now);
      o.frequency.exponentialRampToValueAtTime(150, now + 0.04);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.06);
    },

    setHypoxiaAlarm(on) {
      hypoxiaWant = !!on;
      updateLoops();
    },

    // 6. Periodic Table, Lens, Soap Bubble, Crash Test
    elementNote(atomicNumber = 1) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const z = Math.max(1, Math.min(118, Number(atomicNumber) || 1));
      const idx = (z - 1) % PENTATONIC.length;
      const oct = z > 54 ? 0.5 : z < 11 ? 1.5 : 1.0;
      const freq = PENTATONIC[idx] * oct;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.2, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.45);
    },

    lensDetent() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(980, now);
      o.frequency.exponentialRampToValueAtTime(420, now + 0.018);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.03);
    },

    shutterSnap() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      [0, 0.048].forEach((offset, i) => {
        const src = c.createBufferSource();
        src.buffer = getNoiseBuffer(c);
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = i === 0 ? 1800 : 1200;
        const g = c.createGain();
        g.gain.setValueAtTime(i === 0 ? 0.28 : 0.2, now + offset);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.042);
        src.connect(hp).connect(g).connect(master);
        src.start(now + offset);
        src.stop(now + offset + 0.05);
      });
    },

    bubbleDip() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(280, now);
      o.frequency.exponentialRampToValueAtTime(640, now + 0.16);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.22);
    },

    bubbleStretch(ratio = 0.5) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = 340 + Math.max(0, Math.min(1, ratio)) * 520;
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.07);
    },

    bubblePop() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(760, now);
      o.frequency.exponentialRampToValueAtTime(160, now + 0.055);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.08);
    },

    crashRev(speedKmh = 64) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      const top = 110 + (Number(speedKmh) || 64) * 1.4;
      o.frequency.setValueAtTime(65, now);
      o.frequency.linearRampToValueAtTime(top, now + 0.28);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      o.connect(lp).connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.36);
    },

    crashImpact(peakG = 30, slowMo = false) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const dur = slowMo ? 0.85 : 0.45;
      const intensity = Math.max(0.35, Math.min(1.0, (Number(peakG) || 30) / 50));

      const src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(slowMo ? 520 : 1800, now);
      lp.frequency.exponentialRampToValueAtTime(90, now + dur);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.58 * intensity, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(lp).connect(ng).connect(master);
      src.start(now);
      src.stop(now + dur + 0.02);

      const sub = c.createOscillator();
      const sg = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(slowMo ? 75 : 130, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + dur * 0.7);
      sg.gain.setValueAtTime(0.5 * intensity, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.75);
      sub.connect(sg).connect(master);
      sub.start(now);
      sub.stop(now + dur * 0.8);
    },

    airbagPop() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      const hp = c.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(950, now);
      hp.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.34, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      src.connect(hp).connect(g).connect(master);
      src.start(now);
      src.stop(now + 0.18);
    },

    // 7. Gentle Legacy Lab & Shared UI Sounds
    iceChime(tempC = -15) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const freq = 1100 + Math.abs(Number(tempC) || 15) * 28;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = Math.min(2400, freq);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.5);
    },

    waterDrop(x01 = 0.5) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const f = 420 + (1 - Math.max(0, Math.min(1, x01))) * 340;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 2.1, now + 0.08);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.12);
    },

    woodDrawer() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(175, now);
      o.frequency.exponentialRampToValueAtTime(92, now + 0.085);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.12);
    },

    servoBlip() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(620, now);
      o.frequency.linearRampToValueAtTime(780, now + 0.07);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.11);
    },

    powerSwitch(on = true) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(on ? 520 : 380, now);
      o.frequency.setValueAtTime(on ? 780 : 240, now + 0.03);
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.09);
    },

    poleBend(ratio = 0.5) {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const r = Math.max(0, Math.min(1, Number(ratio) || 0.5));
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(140 + r * 120, now);
      o.frequency.exponentialRampToValueAtTime(240 + r * 260, now + 0.14);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.18);
    },

    barClear() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      [659.25, 880, 1174.66].forEach((freq, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.value = freq;
        const t = now + i * 0.055;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + 0.36);
      });
    },

    barDrop() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(460, now);
      o.frequency.exponentialRampToValueAtTime(160, now + 0.24);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.28);
    },

    setEngineRpm(active, rpm01 = 0.35) {
      engineWant = !!active;
      engineRpm01 = Math.max(0, Math.min(1, Number(rpm01) || 0));
      updateLoops();
    },

    uiPop() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(580, now);
      o.frequency.exponentialRampToValueAtTime(860, now + 0.045);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      o.connect(g).connect(master);
      o.start(now);
      o.stop(now + 0.08);
    },

    missionClear() {
      const c = readyCtx();
      if (!c) return;
      const now = c.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.value = freq;
        const t = now + i * 0.065;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.13, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + 0.3);
      });
    },
  };

  function detectTheme() {
    const shell = document.querySelector('script[src*="lab-shell.js"]');
    if (shell?.dataset.theme === 'light') return 'light';
    if (document.currentScript?.dataset.theme === 'light') return 'light';
    return 'dark';
  }

  function positionPill() {
    if (!pillEl) return;
    const explicitPos = document.querySelector('script[src*="lab-audio.js"]')?.dataset.audioPos;
    const back = document.querySelector('.pw-back-pill');
    const isMob = window.innerWidth <= 768;
    const theme = detectTheme();
    pillEl.dataset.theme = theme;

    if (explicitPos === 'top-right') {
      pillEl.style.top = 'max(12px, env(safe-area-inset-top))';
      pillEl.style.right = 'max(12px, env(safe-area-inset-right))';
      pillEl.style.left = 'auto';
      pillEl.style.bottom = 'auto';
      return;
    }

    if (back) {
      const r = back.getBoundingClientRect();
      const pos = back.dataset.pos || 'top-left';
      if (pos === 'top-right') {
        pillEl.style.top = `${Math.round(r.top)}px`;
        pillEl.style.right = `${Math.round(window.innerWidth - r.left + 8)}px`;
        pillEl.style.left = 'auto';
        pillEl.style.bottom = 'auto';
      } else if (pos === 'bottom-left') {
        pillEl.style.left = `${Math.round(r.right + 8)}px`;
        pillEl.style.bottom = `${Math.round(window.innerHeight - r.bottom)}px`;
        pillEl.style.top = 'auto';
        pillEl.style.right = 'auto';
      } else {
        pillEl.style.top = `${Math.round(r.top)}px`;
        pillEl.style.left = `${Math.round(r.right + (isMob ? 6 : 8))}px`;
        pillEl.style.right = 'auto';
        pillEl.style.bottom = 'auto';
      }
    } else {
      pillEl.style.top = 'max(12px, env(safe-area-inset-top))';
      pillEl.style.left = 'max(128px, env(safe-area-inset-left))';
    }
  }

  function syncPillUI() {
    if (!pillEl) return;
    pillEl.dataset.muted = muted ? 'true' : 'false';
    pillEl.setAttribute('aria-pressed', muted ? 'false' : 'true');
    const speaker = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>' +
      (muted ? '<path d="m16 9.5 4.5 5M20.5 9.5l-4.5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>') + '</svg>';
    pillEl.innerHTML = speaker + (muted ? '静音' : '音效');
  }

  function mountPill() {
    if (document.querySelector('.pw-audio-pill')) {
      pillEl = document.querySelector('.pw-audio-pill');
      syncPillUI();
      positionPill();
      return;
    }
    pillEl = document.createElement('button');
    pillEl.type = 'button';
    pillEl.className = 'pw-audio-pill';
    pillEl.title = '开启 / 关闭科普物理音效';
    pillEl.addEventListener('click', (e) => {
      e.stopPropagation();
      API.setMuted(!muted);
      if (!muted) API.uiPop();
    });
    document.body.appendChild(pillEl);
    syncPillUI();
    requestAnimationFrame(() => positionPill());
    setTimeout(positionPill, 250);
    window.addEventListener('resize', positionPill);
  }

  window.PW_AUDIO = API;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountPill, { once: true });
  } else {
    mountPill();
  }
})();
