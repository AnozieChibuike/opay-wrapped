// Saved wraps. They stay in this browser on this phone, and only if the user turns saving on.
const MAX = 5;
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('wrapped', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('wraps', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction('wraps', mode), r = fn(t.objectStore('wraps'));
      t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}
export const all = async () => ((await run('readonly', (s) => s.getAll())) || []).sort((a, b) => b.when - a.when);
export const remove = (id) => run('readwrite', (s) => s.delete(id));
export const clear = () => run('readwrite', (s) => s.clear());
export async function save(w) {
  await run('readwrite', (s) => s.put(w));
  for (const old of (await all()).slice(MAX)) await remove(old.id);
}
