import { get, set, del, keys } from 'idb-keyval';

// Two small stores in IndexedDB (works in the browser and in the app WebView):
//   cache:<path>  last good response for each GET
//   outbox        dose taps made while offline, replayed on reconnect

export async function readCache(path) {
  return get(`cache:${path}`);
}

export async function writeCache(path, data) {
  try {
    await set(`cache:${path}`, { data, savedAt: new Date().toISOString() });
  } catch {
    // Private mode or storage full: the app still works, just not offline.
  }
}

export async function clearCache() {
  const all = await keys();
  await Promise.all(all.filter((k) => String(k).startsWith('cache:')).map((k) => del(k)));
  await del('outbox');
}

export async function queuedActions() {
  return (await get('outbox')) || [];
}

export async function queueAction(action) {
  const list = await queuedActions();
  list.push(action);
  await set('outbox', list);
  window.dispatchEvent(new CustomEvent('medione:outbox', { detail: list.length }));
}

export async function replaceQueue(list) {
  await set('outbox', list);
  window.dispatchEvent(new CustomEvent('medione:outbox', { detail: list.length }));
}

export function newKey(prefix = 'tap') {
  return `${prefix}-${crypto.randomUUID()}`;
}
