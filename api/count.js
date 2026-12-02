import { redis } from './_db.js';

// The "wraps made so far" picture on the home page.
export default async function handler(req, res) {
  try {
    const n = +(await redis([['HGET', 'wrapped:total', 'wrap']]))[0] || 0;
    if (n < 1) throw new Error('Nothing counted yet');
    const ink = /^[0-9a-f]{6}$/i.exec(new URL(req.url, 'http://x').searchParams.get('c') || '')?.[0] || '111111';
    const text = `${n.toLocaleString('en-NG')} ${n === 1 ? 'year' : 'years'} wrapped so far`;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
    res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 28" width="320" height="28"><circle cx="9" cy="14" r="5" fill="#${ink}"/><text x="24" y="20" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#${ink}">${text}</text></svg>`);
  } catch {
    // A tiny blank picture, which the page keeps hidden.
    res.setHeader('Content-Type', 'image/svg+xml'); res.setHeader('Cache-Control', 'no-store');
    res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  }
}
