// Motion. Everything here is decoration and is skipped when the phone asks for less motion.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const BUS = `<svg viewBox="0 0 150 84" aria-hidden="true"><rect x="3" y="6" width="142" height="62" rx="9" fill="#F9B50B" stroke="#111" stroke-width="4"/><rect x="3" y="40" width="142" height="6" fill="#111"/><rect x="3" y="50" width="142" height="6" fill="#111"/><g fill="#CFE8F2" stroke="#111" stroke-width="3"><rect x="12" y="13" width="26" height="22"/><rect x="43" y="13" width="26" height="22"/><rect x="74" y="13" width="26" height="22"/><path d="M106 13h24l11 22h-35z"/></g><rect x="138" y="49" width="8" height="10" fill="#fff"/><g class="wheel"><circle cx="36" cy="68" r="13" fill="#111"/><circle cx="36" cy="68" r="7" fill="#ddd"/><path d="M36 61v14M29 68h14" stroke="#111" stroke-width="2"/></g><g class="wheel"><circle cx="114" cy="68" r="13" fill="#111"/><circle cx="114" cy="68" r="7" fill="#ddd"/><path d="M114 61v14M107 68h14" stroke="#111" stroke-width="2"/></g></svg>`;

export const notes = (n) => `<div class="notes" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="c${i % 3}" style="left:${(i * 37 + 4) % 88}%;--d:${-(i * 0.83).toFixed(2)}s;--t:${5 + (i * 7) % 4}s">₦</i>`).join('')}</div>`;

export const road = (from, to) => `<div class="road" aria-hidden="true"><i></i><div class="bus" style="--from:${from};--to:${to}">${BUS}</div></div>`;

let timers = [];
export function clearFx() {
  timers.forEach(clearTimeout); timers = [];
  document.querySelectorAll('.leaving,.burst').forEach((e) => e.remove());
}

// Copies the old screen on top, then animates the copy away.
export function leave(el, kind) {
  if (!el || calm()) return;
  document.querySelectorAll('.leaving').forEach((e) => e.remove());
  const c = el.cloneNode(true), y = el.querySelector('.slide')?.scrollTop || 0;
  c.classList.add('leaving', kind); c.inert = true; c.setAttribute('aria-hidden', 'true');
  c.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
  document.body.append(c);
  const s = c.querySelector('.slide'); if (s) s.scrollTop = y;
  timers.push(setTimeout(() => c.remove(), 750));
}

export function burst(theme) {
  if (calm()) return;
  document.querySelectorAll('.burst').forEach((e) => e.remove());
  const b = document.createElement('div'); b.className = 'burst'; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = Array.from({ length: 44 }, () => { const a = Math.random() * 6.28, r = 90 + Math.random() * 300; return `<i class="c${Math.floor(Math.random() * 3)}" style="--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r - 160)}px;--r:${Math.round(Math.random() * 900)}deg;--d:${(Math.random() * 0.25).toFixed(2)}s">${theme === 'owambe' ? '₦' : ''}</i>`; }).join('');
  document.body.append(b); timers.push(setTimeout(() => b.remove(), 3200));
}

// Counts the first number in the text up from zero, and always ends on the exact text.
let frame = 0;
export function countUp(el, text) {
  cancelAnimationFrame(frame);
  const m = /\d[\d,]*(\.\d+)?/.exec(text);
  if (!el || !m || calm()) return;
  const end = parseFloat(m[0].replace(/,/g, '')), dp = m[1] ? m[1].length - 1 : 0, t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, Math.max(0, (t - t0) / 1100)), v = end * (1 - (1 - p) ** 4);
    el.textContent = p === 1 ? text : text.slice(0, m.index) + v.toLocaleString('en-NG', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + text.slice(m.index + m[0].length);
    if (p < 1 && el.isConnected) frame = requestAnimationFrame(step);
  };
  step(t0);
}
