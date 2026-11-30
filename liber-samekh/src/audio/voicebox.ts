import { Capacitor, CapacitorHttp } from '@capacitor/core';
const isNative = () => Capacitor.isNativePlatform();
import { sha256Hex } from '../export/sha256';
import type { FileStore } from '../session/filestore';
import { AudioLibrary } from './library';

/**
 * Voicebox (https://github.com/jamiepine/voicebox) — the user's own local voice-cloning
 * studio running on their computer. We use its OpenAI-compatible endpoint:
 *   POST {base}/v1/audio/speech  {model:"tts-1", voice:"<profile name>", input, response_format}
 *   GET  {base}/v1/audio/voices
 * "tts-1" means "the engine this voice profile is configured for".
 *
 * The phone reaches the computer over the local network, so in Voicebox the user turns
 * on Settings → Server → "Allow network access" (binds 0.0.0.0:17493). Requests go through
 * Capacitor's native HTTP client: no browser Origin header (Voicebox's cross-site guard
 * only blocks browser origins) and no mixed-content block for a plain-http LAN address.
 *
 * Every clip is cached on the phone (keyed by voice + exact text), so a rite that has been
 * prepared once plays offline and never regenerates. Nothing is sent anywhere except the
 * user's own Voicebox.
 */
export interface VoiceboxVoice { id: string; name: string; }

export const normaliseBase = (url: string) => {
  let u = url.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u;
  if (u && !/:\d+$/.test(u.replace(/^https?:\/\//, ''))) u += ':17493';
  return u;
};

async function http(method: 'GET' | 'POST', url: string, body?: unknown, binary = false, timeoutMs = 300000): Promise<{ status: number; data: any; mime: string }> {
  if (isNative()) {
    const r = await CapacitorHttp.request({ method, url, headers: { 'Content-Type': 'application/json' }, data: body, responseType: binary ? 'arraybuffer' : 'json',
      connectTimeout: 8000, readTimeout: timeoutMs });
    return { status: r.status, data: r.data, mime: String(r.headers['Content-Type'] ?? r.headers['content-type'] ?? '') };
  }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    return { status: r.status, data: binary ? new Uint8Array(await r.arrayBuffer()) : await r.json().catch(() => null), mime: r.headers.get('content-type') ?? '' };
  } finally { clearTimeout(t); }
}
const toBytes = (d: any): Uint8Array => {
  if (d instanceof Uint8Array) return d;
  if (typeof d === 'string') { const b = atob(d); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  if (d instanceof ArrayBuffer) return new Uint8Array(d);
  throw new Error('Unexpected audio payload from Voicebox');
};
const errText = (d: any) => d?.error?.message ?? d?.detail ?? (typeof d === 'string' ? d.slice(0, 200) : 'unknown error');

export async function listVoices(base: string): Promise<VoiceboxVoice[]> {
  const r = await http('GET', `${normaliseBase(base)}/v1/audio/voices`, undefined, false, 10000);
  if (r.status !== 200) throw new Error(`Voicebox answered ${r.status}: ${errText(r.data)}`);
  const list = Array.isArray(r.data?.data) ? r.data.data : [];
  return list.map((v: any) => ({ id: String(v.id), name: String(v.name ?? v.id) }));
}

let wavOnly = false; // learned when a Voicebox build has no MP3 encoder
export async function synthesize(base: string, voice: string, text: string): Promise<{ bytes: Uint8Array; mime: string }> {
  for (const fmt of wavOnly ? ['wav'] : ['mp3', 'wav']) {
    const r = await http('POST', `${normaliseBase(base)}/v1/audio/speech`, { model: 'tts-1', voice, input: text, response_format: fmt }, true);
    if (r.status === 200) return { bytes: toBytes(r.data), mime: r.mime || (fmt === 'mp3' ? 'audio/mpeg' : 'audio/wav') };
    let detail = ''; try { detail = errText(JSON.parse(new TextDecoder().decode(toBytes(r.data)))); } catch { /* binary */ }
    if (r.status === 400 && /format/i.test(detail) && fmt === 'mp3') { wavOnly = true; continue; } // server without MP3 encoder: fall back to WAV
    throw new Error(`Voicebox answered ${r.status}${detail ? ': ' + detail : ''}`);
  }
  throw new Error('Voicebox could not produce audio');
}

/** Cache key: voice + exact text, so changed wording regenerates and nothing else does. */
export const clipKey = (voice: string, text: string) => `voicebox:${voice.toLowerCase()}:${sha256Hex(text).slice(0, 24)}`;

export class VoiceboxNarrator {
  private lib: AudioLibrary; private inflight = new Map<string, Promise<string | null>>();
  constructor(store: FileStore, private base: () => string, private voice: () => string) { this.lib = new AudioLibrary(store); }
  configured() { return !!this.base().trim() && !!this.voice().trim(); }
  async cached(text: string): Promise<string | null> {
    const a = (await this.lib.forPassage(clipKey(this.voice(), text), 'voicebox'))[0];
    return a ? this.lib.url(a) : null;
  }
  /** Cached clip URL, or generate it (deduplicated) and cache it. */
  get(text: string, label: string): Promise<string | null> {
    const key = clipKey(this.voice(), text);
    const running = this.inflight.get(key); if (running) return running;
    const p = (async () => {
      const hit = await this.cached(text); if (hit) return hit;
      const { bytes, mime } = await synthesize(this.base(), this.voice(), text);
      const a = await this.lib.add(key, 'voicebox', 'user_owned_voice_clone', bytes, mime, `${this.voice()} · ${label}`);
      return this.lib.url(a);
    })().finally(() => this.inflight.delete(key));
    this.inflight.set(key, p); return p;
  }
}
