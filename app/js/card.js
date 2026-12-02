// Draws a slide as a 1080 x 1920 image for WhatsApp status.
const W = 1080, H = 1920;
export const PAL = {
  receipt: [{ bg: '#1DCF9F', paper: '#FFFFFF', ink: '#210F60', soft: '#1DCF9F', hot: '#210F60' }],
  danfo: [{ bg: '#F9B50B', ink: '#111111', soft: '#FFFFFF', hot: '#111111' }, { bg: '#111111', ink: '#FFFFFF', soft: '#6B6B6B', hot: '#F9B50B' }],
  owambe: [{ bg: '#B3124F', ink: '#FFFFFF', soft: '#FF8FB3', hot: '#FFC53D' }, { bg: '#143C8C', ink: '#FFFFFF', soft: '#7FA0E8', hot: '#FFC53D' }, { bg: '#FFC53D', ink: '#3A0419', soft: '#E8531F', hot: '#B3124F' }, { bg: '#0B5D46', ink: '#FFFFFF', soft: '#7BE0BE', hot: '#FFC53D' }],
};
const FONT = {
  receipt: { hero: ['900', 'Archivo'], text: ['400', 'JetBrains Mono'], bold: ['700', 'JetBrains Mono'], kick: ['400', 'JetBrains Mono'] },
  danfo: { hero: ['400', 'Anton'], text: ['500', 'Barlow Condensed'], bold: ['700', 'Barlow Condensed'], kick: ['400', 'Kaushan Script'] },
  owambe: { hero: ['800', 'Bricolage Grotesque'], text: ['500', 'Bricolage Grotesque'], bold: ['800', 'Bricolage Grotesque'], kick: ['500', 'Bricolage Grotesque'] },
};
function wrap(c, text, max) {
  const lines = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? `${line} ${w}` : w; if (line && c.measureText(t).width > max) { lines.push(line); line = w; } else line = t; }
  return [...lines, line];
}
function trim(c, t, max) { if (c.measureText(t).width <= max) return t; while (t && c.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }

export async function drawCard(slide, theme, index) {
  const F = FONT[theme], P = PAL[theme][index % PAL[theme].length];
  const font = (k, px) => `${F[k][0]} ${px}px "${F[k][1]}", sans-serif`;
  await Promise.all(['hero', 'text', 'bold', 'kick'].flatMap((k) => [document.fonts.load(font(k, 40), 'A'), document.fonts.load(font(k, 40), '₦')]));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); c.textBaseline = 'top';
  const receipt = theme === 'receipt';
  const x = receipt ? 150 : 90, w = W - 2 * x, top = receipt ? 260 : 230, limit = receipt ? 1640 : 1740;

  const layout = (s, paint) => {
    let y = top;
    const put = (txt, k, px, lh, color) => { c.font = font(k, px); c.fillStyle = color; for (const l of wrap(c, txt, w)) { if (paint) c.fillText(l, x, y); y += px * lh; } };
    put(receipt ? slide.kicker.toUpperCase() : slide.kicker, 'kick', 44 * s, 1.3, P.ink); y += 24 * s;
    const hero = theme === 'danfo' ? slide.hero.toUpperCase() : slide.hero;
    let px = 190 * s; c.font = font('hero', px);
    const longest = Math.max(...hero.split(' ').map((t) => c.measureText(t).width));
    if (longest > w) px *= w / longest;
    put(hero, 'hero', px, theme === 'danfo' ? 1.2 : 1.04, P.ink); y += 30 * s;
    if (slide.body) { put(slide.body, 'text', 42 * s, 1.4, P.ink); y += 36 * s; }
    if (slide.chart) {
      const h = 360 * s, g = 8, bw = (w - g * (slide.chart.length - 1)) / slide.chart.length, mx = Math.max(...slide.chart.map((b) => b.v), 1);
      slide.chart.forEach((b, i) => { const bh = b.v / mx * h, bx = x + i * (bw + g); if (!paint) return; c.fillStyle = b.hot ? P.hot : P.soft; c.fillRect(bx, y + h - bh, bw, bh); c.fillStyle = P.ink; c.font = font('text', 28); c.fillText(b.l, bx, y + h + 10); });
      y += h + 70;
    }
    if (slide.sub) put(slide.sub, 'bold', 36 * s, 1.5, P.ink);
    for (const r of slide.rows || []) {
      if (paint) {
        c.strokeStyle = P.ink; c.lineWidth = 3; c.setLineDash(receipt ? [14, 10] : []); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke();
        c.fillStyle = P.ink; c.font = font('bold', 38 * s); const v = trim(c, String(r.v), w * 0.58), vw = c.measureText(v).width; c.fillText(v, x + w - vw, y + 22 * s);
        if (r.a) c.fillText(r.a, x + w * 0.6 - c.measureText(r.a).width, y + 22 * s);
        c.font = font('text', 38 * s); c.fillText(trim(c, r.l, r.a ? w * 0.2 : w - vw - 30), x, y + 22 * s);
      }
      y += 88 * s;
    }
    if (slide.barcode && receipt) { if (paint) { c.fillStyle = P.ink; for (let i = 0, bx = x; bx < x + w; i++) { const bw = [6, 3, 11, 4, 8][i % 5]; c.fillRect(bx, y + 20, Math.min(bw, x + w - bx), 110 * s); bx += bw + [5, 9, 4][i % 3]; } } y += 20 + 110 * s; }
    return y;
  };
  let s = 1; while (s > 0.45 && layout(s, false) > limit) s -= 0.05;
  const end = layout(s, false);

  c.fillStyle = P.bg; c.fillRect(0, 0, W, H);
  if (receipt) {
    const b = Math.max(end + 70, 1000);
    c.fillStyle = P.paper; c.beginPath(); c.moveTo(90, 170); c.lineTo(990, 170); c.lineTo(990, b);
    for (let i = 0; i < 18; i++) { c.lineTo(990 - i * 50 - 25, b + 28); c.lineTo(990 - (i + 1) * 50, b); }
    c.closePath(); c.fill(); c.fillStyle = P.ink; c.beginPath(); c.roundRect ? c.roundRect(60, 150, 960, 40, 20) : c.rect(60, 150, 960, 40); c.fill();
  } else if (theme === 'danfo') {
    for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#FFFFFF' : P.bg === '#111111' ? '#F9B50B' : '#111111'; c.fillRect(i * 90, 90, 90, 60); }
  } else {
    for (const [r, k] of [[430, P.soft], [330, P.hot], [230, P.bg], [130, P.hot]]) { c.globalAlpha = end > 1400 ? 0.18 : 0.9; c.fillStyle = k; c.beginPath(); c.arc(W - 60, H - 60, r, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }
  layout(s, true);
  c.fillStyle = P.ink; c.font = font('bold', 34); c.fillText('My money, wrapped. Unofficial.', 90, H - 110);
  return new Promise((ok, no) => cv.toBlob((b) => b ? ok(b) : no(new Error('Image failed')), 'image/png'));
}
