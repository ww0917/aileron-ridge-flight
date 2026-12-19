// Procedural WebAudio: engine hum tracking throttle, wind tracking speed,
// ring chimes, stall alarm, touchdown thump. Starts on first user input
// (browser autoplay rules), M mutes. No audio files.
export function createAudio() {
  let ctx = null, master = null, engineOsc = null, engineGain = null;
  let windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    // Engine: sawtooth + sub oscillator through a lowpass, pitch = throttle.
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    const sub = ctx.createOscillator(); sub.type = 'triangle';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter); sub.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    engineOsc._sub = sub; engineOsc._filter = filter;
    // Wind: looping filtered noise buffer.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass';
    band.frequency.value = 900; band.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(band); band.connect(windGain); windGain.connect(master);
    noise.start();
  }
  function tone(freq, dur, type = 'sine', vol = 0.22, when = 0, slideTo = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.8; },
    update(f) {
      if (!ctx || !engineOsc) return;
      const flying = f.phase === 'flying';
      const rpm = 52 + f.throttle * 88 + (f.speed > 74 ? 18 : 0);
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineOsc._sub.frequency.setTargetAtTime(rpm / 2, ctx.currentTime, 0.08);
      engineOsc._filter.frequency.setTargetAtTime(380 + f.throttle * 720, ctx.currentTime, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.05 + f.throttle * 0.075 : 0, ctx.currentTime, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.16, f.speed / 620) : 0, ctx.currentTime, 0.15);
    },
    event(name) {
      if (!ctx) return;
      if (name === 'ring') { tone(880, 0.28, 'sine', 0.25); tone(1318, 0.4, 'sine', 0.22, 0.09); tone(1760, 0.5, 'triangle', 0.14, 0.18); }
      else if (name === 'alarm') tone(1180, 0.16, 'square', 0.07);
      else if (name === 'scrape') tone(140, 0.22, 'sawtooth', 0.16, 0, 70);
      else if (name === 'touchgo') { tone(220, 0.18, 'triangle', 0.2, 0, 160); tone(660, 0.25, 'sine', 0.16, 0.12); }
      else if (name === 'crash') { tone(90, 0.8, 'sawtooth', 0.34, 0, 34); tone(55, 1.0, 'triangle', 0.3, 0.05, 28); }
      else if (name === 'win') [523, 659, 784, 1046].forEach((fr, i) => tone(fr, 0.5, 'triangle', 0.22, i * 0.14));
      else if (name === 'lose') [392, 330, 262].forEach((fr, i) => tone(fr, 0.55, 'triangle', 0.2, i * 0.18));
      else if (name === 'click') tone(740, 0.08, 'sine', 0.14);
    },
  };
}
