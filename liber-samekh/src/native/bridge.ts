import { Capacitor, registerPlugin, PluginListenerHandle } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { FileStore } from '../session/filestore';
import { IdbFileStore } from '../session/filestore';

/** Native Android plugin (android/app/src/main/java/com/discoveryscience/libersamekh/LsNativePlugin.java). */
export interface HeadingEvent { status: string; heading?: number; accuracy?: number; reference?: 'true north' | 'magnetic north'; declination?: number; pitch?: number; roll?: number; timestamp?: number; }
interface LsNativePlugin {
  compassStart(): Promise<{ status: string }>; compassStop(): Promise<void>; compassCalibrate(): Promise<void>;
  compassSetLocation(o: { latitude: number; longitude: number; altitude?: number }): Promise<{ declination: number }>;
  addListener(e: 'heading', cb: (h: HeadingEvent) => void): Promise<PluginListenerHandle>;
  location(): Promise<{ latitude: number; longitude: number; accuracy: number; approximate: boolean; source: string }>;
  speak(o: { text: string; rate?: number; pitch?: number; lang?: string }): Promise<void>; stopSpeaking(): Promise<void>;
  sessionStart(o: { title: string; text: string }): Promise<void>; sessionStop(): Promise<void>;
  secureSet(o: { key: string; value: string }): Promise<void>; secureGet(o: { key: string }): Promise<{ value: string | null }>; secureRemove(o: { key: string }): Promise<void>;
  dictate(o: { prompt?: string }): Promise<{ text: string }>;
  keepScreenOn(o: { on: boolean }): Promise<void>;
}
export const isNative = () => Capacitor.isNativePlatform();
export const LsNative = registerPlugin<LsNativePlugin>('LsNative');

export class CapFileStore implements FileStore {
  private dir = Directory.Data;
  async append(path: string, text: string) { await Filesystem.appendFile({ path, data: text, directory: this.dir, encoding: Encoding.UTF8 }).catch(async (e) => {
    if (String(e).includes('does not exist') || String(e).includes('not exist')) await Filesystem.writeFile({ path, data: text, directory: this.dir, encoding: Encoding.UTF8, recursive: true }); else throw e; }); }
  async write(path: string, data: string | Uint8Array) {
    if (typeof data === 'string') await Filesystem.writeFile({ path, data, directory: this.dir, encoding: Encoding.UTF8, recursive: true });
    else await Filesystem.writeFile({ path, data: b64(data), directory: this.dir, recursive: true });
  }
  async appendBytes(path: string, data: Uint8Array) {
    try { await Filesystem.appendFile({ path, data: b64(data), directory: this.dir }); } catch { await Filesystem.writeFile({ path, data: b64(data), directory: this.dir, recursive: true }); }
  }
  async readText(path: string) { try { return (await Filesystem.readFile({ path, directory: this.dir, encoding: Encoding.UTF8 })).data as string; } catch { return null; } }
  async readBytes(path: string) { try { const r = await Filesystem.readFile({ path, directory: this.dir }); return unb64(r.data as string); } catch { return null; } }
  async list(dir: string) { try { return (await Filesystem.readdir({ path: dir, directory: this.dir })).files.map((f) => f.name).sort(); } catch { return []; } }
  async remove(path: string) { await Filesystem.deleteFile({ path, directory: this.dir }).catch(() => undefined); }
  async removeDir(dir: string) { await Filesystem.rmdir({ path: dir, directory: this.dir, recursive: true }).catch(() => undefined); }
  async exists(path: string) { try { await Filesystem.stat({ path, directory: this.dir }); return true; } catch { return false; } }
  async uri(path: string) { try { return (await Filesystem.getUri({ path, directory: this.dir })).uri; } catch { return null; } }
}
function b64(u: Uint8Array) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s: string) { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

export const fileStore: FileStore = isNative() ? new CapFileStore() : new IdbFileStore();

/** Byte sink that streams an export straight to a file in the cache directory (native) or memory (web). */
export class FileSink {
  private chunks: Uint8Array[] = []; private size = 0; private first = true;
  constructor(public path: string) {}
  async write(c: Uint8Array) {
    if (!isNative()) { this.chunks.push(c); return; }
    this.chunks.push(c); this.size += c.length;
    if (this.size > 1 << 20) await this.flush();
  }
  private async flush() {
    if (!this.chunks.length) return; const all = new Uint8Array(this.size); let o = 0; for (const c of this.chunks) { all.set(c, o); o += c.length; }
    this.chunks = []; this.size = 0;
    if (this.first) { await Filesystem.writeFile({ path: this.path, data: b64(all), directory: Directory.Cache, recursive: true }); this.first = false; }
    else await Filesystem.appendFile({ path: this.path, data: b64(all), directory: Directory.Cache });
  }
  async close() { if (isNative()) await this.flush(); }
  blob(type: string) { return new Blob(this.chunks as BlobPart[], { type }); }
}
/** Share via the Android share sheet (native) or download (web). */
export async function shareFile(sink: FileSink, filename: string, mime: string, title: string) {
  if (isNative()) {
    const { uri } = await Filesystem.getUri({ path: sink.path, directory: Directory.Cache });
    await Share.share({ title, url: uri, dialogTitle: title });
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(sink.blob(mime)); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
}
export async function shareText(filename: string, text: string, mime = 'text/csv') {
  const s = new FileSink(`exports/${filename}`); await s.write(new TextEncoder().encode(text)); await s.close(); await shareFile(s, filename, mime, filename);
}

/** Location: native fused provider, browser geolocation fallback. */
export async function getLocation(): Promise<{ lat: number; lon: number; source: string; accuracy?: number }> {
  if (isNative()) { const r = await LsNative.location(); return { lat: r.latitude, lon: r.longitude, source: r.source + (r.approximate ? ' (approximate)' : ''), accuracy: r.accuracy }; }
  return new Promise((res, rej) => navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude, source: 'browser geolocation', accuracy: p.coords.accuracy }), rej, { timeout: 15000 }));
}
export async function speak(text: string, rate = 0.85) {
  if (isNative()) return LsNative.speak({ text, rate });
  if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(text); u.rate = rate; speechSynthesis.speak(u); }
}
export async function stopSpeaking() { if (isNative()) return LsNative.stopSpeaking(); if ('speechSynthesis' in window) speechSynthesis.cancel(); }
export async function sessionForeground(on: boolean, title = 'Recording EEG session', text = 'Liber Samekh is recording. Tap to return.') {
  if (!isNative()) return; if (on) await LsNative.sessionStart({ title, text }); else await LsNative.sessionStop();
}
export async function dictate(): Promise<string> { if (isNative()) return (await LsNative.dictate({ prompt: 'Speak your observation' })).text; throw new Error('Voice dictation needs the Android app.'); }
export const secure = {
  set: (key: string, value: string) => (isNative() ? LsNative.secureSet({ key, value }) : Promise.resolve(sessionStorage.setItem(key, value))),
  get: async (key: string) => (isNative() ? (await LsNative.secureGet({ key })).value : sessionStorage.getItem(key)),
  remove: (key: string) => (isNative() ? LsNative.secureRemove({ key }) : Promise.resolve(sessionStorage.removeItem(key))),
};
