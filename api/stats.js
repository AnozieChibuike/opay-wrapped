import { createHash, timingSafeEqual } from 'node:crypto';
import { asMap, day, redis } from './_db.js';
const sha = (s) => createHash('sha256').update(s).digest();

// The owner's private numbers page. Any username works; the password is STATS_PASSWORD.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const pass = process.env.STATS_PASSWORD;
  if (!pass) { res.statusCode = 503; return res.end('Set STATS_PASSWORD in Vercel, then redeploy.'); }
  const m = /^Basic (.+)$/.exec(req.headers.authorization || '');
  const given = m ? Buffer.from(m[1], 'base64').toString().split(':').slice(1).join(':') : '';
  if (!timingSafeEqual(sha(given), sha(pass))) {
    res.statusCode = 401; res.setHeader('WWW-Authenticate', 'Basic realm="Wrapped numbers", charset="UTF-8"');
    return res.end('Wrong password.');
  }
  const days = Array.from({ length: 14 }, (_, i) => day(13 - i));
  let t, per;
  try {
    const r = await redis([['HGETALL', 'wrapped:total'], ...days.map((d) => ['HGETALL', `wrapped:day:${d}`])]);
    t = asMap(r[0]); per = r.slice(1).map(asMap);
  } catch (e) { console.error(e.message); res.statusCode = 503; return res.end('The database is not connected. Add Upstash Redis in Vercel, then redeploy.'); }
  const n = (x) => (x || 0).toLocaleString('en-NG');
  const card = (l, v) => `<div class="c"><b>${n(v)}</b><span>${l}</span></div>`;
  const mx = Math.max(1, ...per.map((p) => p.visit || 0));
  const pct = t.wrap ? Math.round((t.finish || 0) / t.wrap * 100) : 0;
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Wrapped numbers</title>
<style>body{margin:0;background:#210F60;color:#fff;font:16px/1.4 Arial,sans-serif}main{max-width:820px;margin:auto;padding:24px 16px 60px}h1{color:#1DCF9F;font-size:34px;margin:0 0 18px}h2{margin:30px 0 12px;font-size:20px}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}.c{background:#ffffff1f;border-radius:16px;padding:16px}.c b{display:block;font-size:32px}.s{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:8px 6px;border-top:1px solid #ffffff33}td:first-child,th:first-child{text-align:left;white-space:nowrap}i{display:block;height:8px;border-radius:4px;background:#1DCF9F;min-width:1px}</style>
<main><h1>Wrapped numbers</h1><div class="g">${card('People who visited', t.new)}${card('People who made a wrap', t.firstwrap)}${card('Wraps made', t.wrap)}${card('Visits', t.visit)}${card('Stories finished', t.finish)}${card('Shares started', t.share)}</div>
<p>${pct}% of wraps were watched to the end. A person means one browser on one phone, so someone with two phones counts twice.</p>
<h2>Style used for wraps</h2><div class="g">${card('Receipt', t.receipt)}${card('Danfo', t.danfo)}${card('Owambe', t.owambe)}</div>
<h2>Last 14 days (Lagos time)</h2><div class="s"><table><tr><th>Day</th><th style="width:30%"></th><th>Visits</th><th>New</th><th>Wraps</th><th>Shares</th></tr>${days.map((d, i) => `<tr><td>${d}</td><td><i style="width:${(per[i].visit || 0) / mx * 100}%"></i></td><td>${n(per[i].visit)}</td><td>${n(per[i].new)}</td><td>${n(per[i].wrap)}</td><td>${n(per[i].share)}</td></tr>`).reverse().join('')}</table></div></main></html>`);
}
