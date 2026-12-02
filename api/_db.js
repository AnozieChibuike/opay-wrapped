// Talks to an Upstash Redis database through its web address.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const EVENTS = ['visit', 'new', 'wrap', 'firstwrap', 'finish', 'share', 'receipt', 'danfo', 'owambe'];

export async function redis(commands) {
  if (!URL_ || !TOKEN) throw new Error('No database is connected');
  const r = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw new Error(`Database error ${r.status}`);
  return (await r.json()).map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}
// Days follow Lagos time (UTC+1).
export const day = (back = 0) => new Date(Date.now() + 3600e3 - back * 864e5).toISOString().slice(0, 10);
export const asMap = (a) => { const o = {}; for (let i = 0; i < (a || []).length; i += 2) o[a[i]] = +a[i + 1] || 0; return o; };
