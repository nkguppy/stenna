const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('stenna', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('meetings', {keyPath: 'id'});
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
let db;
const run = async (mode, f) => {
  db ??= await open();
  return new Promise((ok, no) => {
    const tx = db.transaction('meetings', mode), r = f(tx.objectStore('meetings'));
    tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => no(tx.error);
  });
};
export const save = m => run('readwrite', s => s.put(m));
export const remove = id => run('readwrite', s => s.delete(id));
export const all = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.id - a.id);
