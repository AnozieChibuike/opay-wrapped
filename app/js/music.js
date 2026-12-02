// An original loop made from code on the phone. There is no audio file and no licence to clear.
let ctx, buffer, making, src, gain, want = false;
const BPM = 106, STEP = 60 / BPM / 4, BARS = 8, LEN = BARS * 16 * STEP;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

// Writes the sound straight into memory. Notes that run past the end wrap to the start, so the loop has no gap.
export async function compose(rate, rest = () => new Promise((r) => setTimeout(r))) {
  const N = Math.round(LEN * rate), L = new Float32Array(N), R = new Float32Array(N), SL = new Float32Array(N), SR = new Float32Array(N);
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  const voice = (t, len, peak, pan, send, fn) => {
    const i0 = Math.round(t * rate), n = Math.round(len * rate), gl = peak * Math.sqrt((1 - pan) / 2), gr = peak * Math.sqrt((1 + pan) / 2), k = 6.5 / n, at = 0.004 * rate;
    for (let i = 0; i < n; i++) {
      const v = fn(i / rate) * Math.exp(-i * k) * Math.min(1, i / at) * Math.min(1, (n - i) / at), j = (i0 + i) % N;
      L[j] += v * gl; R[j] += v * gr; if (send) { SL[j] += v * gl; SR[j] += v * gr; }
    }
  };
  const tau = Math.PI * 2;
  const sine = (hzv) => (x) => Math.sin(tau * hzv * x);
  const soft = (hzv) => (x) => Math.sin(tau * hzv * x) - Math.sin(tau * hzv * 3 * x) / 9 + Math.sin(tau * hzv * 5 * x) / 25;
  // A pitch that starts high and drops, for drums.
  const drop = (hi, lo, q) => (x) => Math.sin(tau * (lo * x + (hi - lo) * q * (1 - Math.exp(-x / q))));
  const hiss = () => { let p = 0; return () => { const w = rnd(), v = w - p; p = w; return v * 0.6; }; };
  const knock = () => { const h = hiss(); return (x) => Math.sin(tau * 1750 * x) * 0.6 + Math.sin(tau * 2630 * x) * 0.3 + h() * 0.35; };

  const CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
  const BASS = [45, 41, 36, 43];
  const TUNE = [
    [0, 76, 3, 74, 6, 72, 10, 69, 13, 72], [0, 72, 3, 69, 6, 72, 10, 74, 14, 72],
    [0, 76, 3, 79, 6, 76, 10, 74, 13, 72], [0, 74, 4, 71, 7, 74, 10, 79, 14, 74],
  ];
  for (let b = 0; b < BARS; b++) {
    const c = b % 4, at = (st) => (b * 16 + st) * STEP;
    for (const st of [0, 6, 10]) voice(at(st), 0.26, 0.9, 0, false, drop(150, 47, 0.03));
    for (const st of [3, 6, 10, 12]) voice(at(st), 0.08, 0.34, 0.25, false, knock());
    for (let st = 0; st < 16; st++) voice(at(st) + (st % 2 ? STEP * 0.12 : 0), 0.06, st % 4 === 2 ? 0.26 : 0.12, -0.35, false, hiss());
    for (const st of [0, 3, 6, 10, 13]) { const n = hz(BASS[c] + (st === 13 ? 12 : 0)); voice(at(st), 0.42, 0.55, 0, false, drop(n * 1.9, n, 0.025)); voice(at(st), 0.24, 0.16, 0, false, soft(n * 2)); }
    for (const st of [2, 5, 8, 11, 14]) CH[c].forEach((n, i) => voice(at(st), 0.24, 0.12, (i - 1) * 0.5, true, soft(hz(n + 12))));
    for (let i = 0; i < TUNE[c].length; i += 2) { const n = hz(TUNE[c][i + 1]); voice(at(TUNE[c][i]), 0.6, 0.26, 0.15, true, sine(n)); voice(at(TUNE[c][i]), 0.12, 0.06, 0.15, false, sine(n * 4)); }
    if (b === BARS - 1) [0, 1, 2, 3].forEach((k) => voice(at(12 + k), 0.2, 0.4, -0.2, false, drop(330 - k * 45, 140, 0.04)));
    await rest();
  }
  const d = Math.round(STEP * 3 * rate);
  [[L, SR], [R, SL]].forEach(([out, from]) => { for (let e = 1, g = 0.3; e < 5; e++, g *= 0.45) for (let i = 0; i < N; i++) out[(i + e * d) % N] += from[i] * g; });
  let peak = 0;
  for (const ch of [L, R]) for (let i = 0; i < N; i++) { ch[i] = Math.tanh(ch[i] * 1.1); peak = Math.max(peak, Math.abs(ch[i])); }
  for (const ch of [L, R]) for (let i = 0; i < N; i++) ch[i] *= 0.85 / peak;
  return [L, R];
}
async function make() {
  const rate = 32000, parts = await compose(rate), b = ctx.createBuffer(2, parts[0].length, rate);
  parts.forEach((p, c) => b.copyToChannel(p, c));
  return b;
}

export const playing = () => want;
export const peek = () => ({ want, state: ctx?.state, live: !!src, seconds: buffer?.duration, peak: buffer ? buffer.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0) : 0, edge: buffer ? Math.abs(buffer.getChannelData(0)[0] - buffer.getChannelData(0)[buffer.length - 1]) : 0 });

// Call from a tap, because phones only allow sound after one.
export function unlock() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    making ||= make().then((b) => { buffer = b; });
    making.catch(() => {});
  } catch { /* no sound on this phone */ }
}
export async function play() {
  want = true; unlock();
  try { await making; } catch { want = false; return; }
  if (!want || src || !buffer) return;
  gain = ctx.createGain(); gain.gain.setValueAtTime(0.0001, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 1);
  src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true; src.connect(gain).connect(ctx.destination); src.start();
}
export function stop() {
  want = false;
  if (!src) return;
  const s = src, g = gain; src = null;
  g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
  s.stop(ctx.currentTime + 0.6);
}
document.addEventListener('visibilitychange', () => { if (ctx && src) document.hidden ? ctx.suspend() : ctx.resume(); });
