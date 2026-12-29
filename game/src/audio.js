// Synthesized rink sounds: stone rumble, broom swish, granite click and a
// soft chime when an end is scored. No audio files, everything is WebAudio.

let ctx = null;
let master = null;
let slideNodes = null;
let enabled = true;

export function setSoundEnabled(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.5 : 0;
}

export function soundEnabled() {
  return enabled;
}

function ensureContext() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.5 : 0;
  master.connect(ctx.destination);
  return ctx;
}

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Continuous rumble while a stone slides; level follows its speed.
export function slideSound(speed, sweeping) {
  if (!ensureContext()) return;
  if (!slideNodes) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(2);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    slideNodes = { source, filter, gain };
  }
  const level = Math.min(0.22, speed / 2400) * (sweeping ? 1.5 : 1);
  slideNodes.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.05);
  slideNodes.filter.frequency.setTargetAtTime(sweeping ? 900 : 420 + speed, ctx.currentTime, 0.08);
}

export function stopSlideSound() {
  if (slideNodes && ctx) slideNodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
}

// Granite on granite: a short bright click scaled by impact.
export function collisionSound(strength) {
  if (!ensureContext()) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1900 + strength * 900, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(700, ctx.currentTime + 0.07);
  gain.gain.setValueAtTime(0.12 + strength * 0.3, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
  osc.connect(gain).connect(master);
  osc.start();
  osc.stop(ctx.currentTime + 0.14);
}

// Two soft notes when the end is counted, rising for a score, level for blank.
export function scoreSound(scored) {
  if (!ensureContext()) return;
  const notes = scored ? [523.25, 783.99] : [392, 392];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = ctx.currentTime + i * 0.16;
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.16, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + 0.55);
  });
}

export function deliverySound() {
  if (!ensureContext()) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(220, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(330, ctx.currentTime + 0.12);
  gain.gain.setValueAtTime(0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
  osc.connect(gain).connect(master);
  osc.start();
  osc.stop(ctx.currentTime + 0.2);
}
