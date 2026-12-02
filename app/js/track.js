// Anonymous counts. Only the fixed words below are ever sent: no names, amounts or IDs.
const WORDS = ['visit', 'new', 'wrap', 'firstwrap', 'finish', 'share', 'receipt', 'danfo', 'owambe'];
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
let queue = [];
try { const q = JSON.parse(get('counts') || '[]'); if (Array.isArray(q)) queue = q.filter((w) => WORDS.includes(w)); } catch {}

function send(word) {
  return new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(true); i.onerror = () => ok(false);
    i.src = `api/hit?e=${word}&n=${Math.random().toString(36).slice(2, 8)}`;
  });
}
let busy = false;
async function flush() {
  if (busy || !navigator.onLine) return;
  busy = true;
  while (queue.length && navigator.onLine) {
    if (!(await send(queue[0]))) break;
    queue.shift(); set('counts', JSON.stringify(queue));
  }
  busy = false;
}
// Counts made offline wait here and go out later.
export function count(word) {
  if (!WORDS.includes(word) || queue.length >= 40) return;
  queue.push(word); set('counts', JSON.stringify(queue)); flush();
}
export function countOnce(word) {
  if (get(`did-${word}`)) return;
  set(`did-${word}`, '1'); count(word);
}
addEventListener('online', flush);
