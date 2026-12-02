// Stockage local (IndexedDB). Aucune donnée n'est envoyée sur Internet.
const DB_NAME = "qcmqr";
const STORES = ["classes", "quizzes"];
let dbp;

function open() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { STORES.forEach((s) => req.result.createObjectStore(s, { keyPath: "id" })); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const getAll = (s) => tx(s, "readonly", (st) => st.getAll());
export const get = (s, id) => tx(s, "readonly", (st) => st.get(id));
export const put = (s, obj) => tx(s, "readwrite", (st) => { st.put(obj); });
export const del = (s, id) => tx(s, "readwrite", (st) => { st.delete(id); });

export async function exportAll() {
  return { app: "qcmqr", version: 1, exportedAt: new Date().toISOString(), classes: await getAll("classes"), quizzes: await getAll("quizzes") };
}
export async function importAll(data) {
  if (!data || data.app !== "qcmqr" || !Array.isArray(data.classes) || !Array.isArray(data.quizzes)) throw new Error("Fichier de sauvegarde invalide.");
  for (const c of data.classes) await put("classes", c);
  for (const q of data.quizzes) await put("quizzes", q);
}
export async function clearAll() {
  for (const s of STORES) await tx(s, "readwrite", (st) => { st.clear(); });
}
export async function requestPersistence() {
  try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch (e) { return false; }
}
