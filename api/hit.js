import { EVENTS, day, redis } from './_db.js';
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

// Adds one to a counter. It reads nothing about the visitor.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const e = new URL(req.url, 'http://x').searchParams.get('e');
  const site = req.headers['sec-fetch-site'];
  if (req.method !== 'GET' || !EVENTS.includes(e) || (site && site !== 'same-origin')) { res.statusCode = 400; return res.end(); }
  const d = `wrapped:day:${day()}`;
  try { await redis([['HINCRBY', 'wrapped:total', e, 1], ['HINCRBY', d, e, 1], ['EXPIRE', d, 60 * 86400]]); }
  catch (err) { console.error(err.message); res.statusCode = 503; return res.end(); }
  res.setHeader('Content-Type', 'image/gif');
  res.end(GIF);
}
