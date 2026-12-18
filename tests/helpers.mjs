import { createServer } from 'vite';

/**
 * Load TypeScript app modules in Node through Vite's SSR module loader.
 * This runs the real source modules without adding a second test bundler.
 */
export async function createAppServer(paths) {
  const server = await createServer({
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true },
  });
  const modules = {};
  try {
    for (const path of paths) modules[path] = await server.ssrLoadModule(path);
  } catch (err) {
    await server.close();
    throw err;
  }
  return { server, modules };
}

/** Small localStorage double with optional failing keys for quota/error tests. */
export class MemoryStorage {
  constructor(entries = {}) {
    this.data = new Map(Object.entries(entries).map(([key, value]) => [key, String(value)]));
    this.failKeys = new Set();
  }

  get length() {
    return this.data.size;
  }

  key(index) {
    return [...this.data.keys()][index] ?? null;
  }

  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  }

  setItem(key, value) {
    if (this.failKeys.has(key)) throw quotaError();
    this.data.set(key, String(value));
  }

  removeItem(key) {
    this.data.delete(key);
  }

  clear() {
    this.data.clear();
  }
}

export function quotaError() {
  return Object.assign(new Error('Storage quota exceeded'), { name: 'QuotaExceededError' });
}

export function installLocalStorage(entries = {}) {
  const storage = new MemoryStorage(entries);
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  return storage;
}
