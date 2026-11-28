import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { Sha256 } from './sha256';

export interface ByteSink { write(chunk: Uint8Array): Promise<void> | void; close?(): Promise<void> | void; }
export class MemorySink implements ByteSink {
  chunks: Uint8Array[] = []; length = 0;
  write(c: Uint8Array) { this.chunks.push(c); this.length += c.length; }
  bytes(): Uint8Array { const out = new Uint8Array(this.length); let o = 0; for (const c of this.chunks) { out.set(c, o); o += c.length; } return out; }
}

const enc = new TextEncoder();

/**
 * Streaming ZIP writer (fflate).  Entries are added one at a time and pushed in
 * chunks, so a large raw recording never has to exist in memory as one string.
 * Each entry's SHA-256 is computed on the way through (for checksums.sha256).
 */
export class ZipStream {
  private zip: Zip; private pending: Promise<void> = Promise.resolve(); private done!: Promise<void>; private resolveDone!: () => void; private err: unknown = null;
  readonly checksums: { path: string; sha256: string; bytes: number }[] = [];
  constructor(private sink: ByteSink) {
    this.done = new Promise((r) => { this.resolveDone = r; });
    this.zip = new Zip((e, chunk, final) => {
      if (e) { this.err = e; return; }
      this.pending = this.pending.then(() => this.sink.write(chunk));
      if (final) this.pending.then(() => this.resolveDone());
    });
  }
  /** Add an entry from an async iterable of string/byte chunks. */
  async addStream(path: string, chunks: AsyncIterable<string | Uint8Array> | Iterable<string | Uint8Array>, compress = true) {
    const f = compress ? new ZipDeflate(path, { level: 6 }) : new ZipPassThrough(path);
    this.zip.add(f); const h = new Sha256(); let bytes = 0;
    for await (const c of chunks as AsyncIterable<string | Uint8Array>) {
      const u = typeof c === 'string' ? enc.encode(c) : c; h.update(u); bytes += u.length; f.push(u, false);
      await this.pending; if (this.err) throw this.err;
    }
    f.push(new Uint8Array(0), true); await this.pending;
    this.checksums.push({ path, sha256: h.hex(), bytes });
  }
  add(path: string, data: string | Uint8Array, compress = true) { return this.addStream(path, [data], compress); }
  async finish() { this.zip.end(); await this.done; await this.pending; if (this.err) throw this.err; await this.sink.close?.(); }
}
