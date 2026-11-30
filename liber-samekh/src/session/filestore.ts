/**
 * Storage abstraction.  On Android: Capacitor Filesystem, Directory.Data
 * (app-private, excluded from backup via android:allowBackup="false").
 * In tests: MemoryFileStore.  In a desktop browser (development): IndexedDB.
 */
export interface FileStore {
  append(path: string, text: string): Promise<void>;
  write(path: string, data: string | Uint8Array): Promise<void>;
  readText(path: string): Promise<string | null>;
  readBytes(path: string): Promise<Uint8Array | null>;
  list(dir: string): Promise<string[]>;
  remove(path: string): Promise<void>;
  removeDir(dir: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  /** Absolute URI for native sharing, where supported. */
  uri?(path: string): Promise<string | null>;
}

const enc = new TextEncoder(), dec = new TextDecoder();

export class MemoryFileStore implements FileStore {
  files = new Map<string, string | Uint8Array>();
  async append(p: string, t: string) { const v = this.files.get(p); this.files.set(p, (typeof v === 'string' ? v : v ? dec.decode(v) : '') + t); }
  async write(p: string, d: string | Uint8Array) { this.files.set(p, d); }
  async readText(p: string) { const v = this.files.get(p); return v === undefined ? null : typeof v === 'string' ? v : dec.decode(v); }
  async readBytes(p: string) { const v = this.files.get(p); return v === undefined ? null : typeof v === 'string' ? enc.encode(v) : v; }
  async list(dir: string) {
    const pre = dir.replace(/\/$/, '') + '/'; const out = new Set<string>();
    for (const k of this.files.keys()) if (k.startsWith(pre)) out.add(k.slice(pre.length).split('/')[0]);
    return [...out].sort();
  }
  async remove(p: string) { this.files.delete(p); }
  async removeDir(dir: string) { const pre = dir.replace(/\/$/, '') + '/'; for (const k of [...this.files.keys()]) if (k.startsWith(pre)) this.files.delete(k); }
  async exists(p: string) { return this.files.has(p) || [...this.files.keys()].some((k) => k.startsWith(p.replace(/\/$/, '') + '/')); }
}

/** Browser development store (IndexedDB, one record per file). */
export class IdbFileStore implements FileStore {
  private db: Promise<IDBDatabase>;
  constructor(name = 'liber-samekh-files') {
    // the promise's rejection (no IndexedDB, e.g. under Node) surfaces on first use, never as an unhandled rejection
    this.db = new Promise((res, rej) => { if (typeof indexedDB === 'undefined') { rej(new Error('IndexedDB unavailable')); return; } const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    this.db.catch(() => undefined);
  }
  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db; return new Promise((res, rej) => { const q = fn(db.transaction('f', mode).objectStore('f')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  }
  async append(p: string, t: string) { const v = await this.readText(p); await this.write(p, (v ?? '') + t); }
  async write(p: string, d: string | Uint8Array) { await this.tx('readwrite', (s) => s.put(d, p)); }
  async readText(p: string) { const v = await this.tx<any>('readonly', (s) => s.get(p)); return v === undefined ? null : typeof v === 'string' ? v : dec.decode(v); }
  async readBytes(p: string) { const v = await this.tx<any>('readonly', (s) => s.get(p)); return v === undefined ? null : typeof v === 'string' ? enc.encode(v) : v; }
  async list(dir: string) {
    const keys = (await this.tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys())) as string[]; const pre = dir.replace(/\/$/, '') + '/';
    return [...new Set(keys.filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length).split('/')[0]))].sort();
  }
  async remove(p: string) { await this.tx('readwrite', (s) => s.delete(p)); }
  async removeDir(dir: string) { const keys = (await this.tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys())) as string[]; for (const k of keys) if (k.startsWith(dir.replace(/\/$/, '') + '/')) await this.remove(k); }
  async exists(p: string) { return (await this.readBytes(p)) !== null || (await this.list(p)).length > 0; }
}

/** Ordered, buffered appender: never holds more than ~maxBuffer characters per file in memory. */
export class BufferedAppender {
  private buf = new Map<string, string[]>(); private size = new Map<string, number>(); private chain: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setInterval> | null = null; bytesWritten = 0; lastError: string | null = null;
  constructor(private store: FileStore, private maxBuffer = 256 * 1024, flushMs = 1000) {
    if (flushMs > 0) this.timer = setInterval(() => void this.flush(), flushMs);
  }
  append(path: string, text: string) {
    let a = this.buf.get(path); if (!a) { a = []; this.buf.set(path, a); }
    a.push(text); const s = (this.size.get(path) ?? 0) + text.length; this.size.set(path, s);
    if (s > this.maxBuffer) void this.flushPath(path);
  }
  private flushPath(path: string): Promise<void> {
    const a = this.buf.get(path); if (!a || !a.length) return this.chain;
    const text = a.join(''); this.buf.set(path, []); this.size.set(path, 0);
    this.chain = this.chain.then(() => this.store.append(path, text)).then(() => { this.bytesWritten += text.length; })
      .catch((e) => { this.lastError = String(e); console.error('write failed', path, e); });
    return this.chain;
  }
  flush(): Promise<void> { for (const p of this.buf.keys()) void this.flushPath(p); return this.chain; }
  async close() { if (this.timer) clearInterval(this.timer); this.timer = null; await this.flush(); }
}
