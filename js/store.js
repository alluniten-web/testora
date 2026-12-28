// Состояние приложения и его хранение в IndexedDB.
import { emptyData } from './model.js';

export const state = {
  data: emptyData(),
  settings: { theme: 'auto', accent: 'orange', size: 'normal', compact: false, name: '' },
  session: null,
  persistent: true,
};

const DB = 'testora', STORE = 'kv';
let db = null;
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel(DB) : null;

const wrap = (req) => new Promise((ok, fail) => { req.onsuccess = () => ok(req.result); req.onerror = () => fail(req.error); });

async function open() {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  return wrap(req);
}
const get = (key) => wrap(db.transaction(STORE).objectStore(STORE).get(key));

async function read() {
  const [library, progress, settings, session] = await Promise.all(['library', 'progress', 'settings', 'session'].map(get));
  Object.assign(state.data, emptyData(), library, progress);
  Object.assign(state.settings, settings);
  state.session = session ?? null;
}

export async function load(onOutsideChange) {
  try {
    db = await open();
    await read();
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    console.error(e);
    state.persistent = false;
  }
  if (channel) channel.onmessage = async () => { if (db) { await read(); onOutsideChange(); } };
}

const slices = {
  library: () => ({ folders: state.data.folders, tests: state.data.tests, deleted: state.data.deleted }),
  progress: () => ({ progress: state.data.progress, sessions: state.data.sessions }),
  settings: () => state.settings,
  session: () => state.session,
};

let onError = () => {};
export const onSaveError = (fn) => { onError = fn; };

export async function save(...keys) {
  if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    for (const k of keys) tx.objectStore(STORE).put(slices[k](), k);
    await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => fail(tx.error); });
    channel?.postMessage(keys);
  } catch (e) {
    console.error(e);
    onError();
  }
}
