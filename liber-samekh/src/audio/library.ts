import { uuid } from '../core/util';
import type { FileStore } from '../session/filestore';

/**
 * Narration library.  Each asset is bound to a passage id (e.g. "I.B" or "I.B#3") AND
 * to the text_version it was recorded against, so a later revision of the text never
 * silently plays audio for different words.
 * Sources: user recording (microphone), imported WAV/MP3/M4A/OGG, or a user-owned file
 * from any voice tool (including voice-cloning output the user owns).  On-device
 * text-to-speech is generated live and not stored.
 */
export type AudioSource = 'user_recording' | 'imported_file' | 'user_owned_voice_clone' | 'original_narration';
export interface AudioAsset { id: string; passageId: string; textVersion: string; source: AudioSource; mime: string; file: string; createdUtc: string; label: string; durationSec: number | null; }

export class AudioLibrary {
  constructor(private store: FileStore) {}
  async index(): Promise<AudioAsset[]> { const t = await this.store.readText('audio/index.json'); return t ? JSON.parse(t) : []; }
  private async save(a: AudioAsset[]) { await this.store.write('audio/index.json', JSON.stringify(a, null, 1)); }
  async add(passageId: string, textVersion: string, source: AudioSource, bytes: Uint8Array, mime: string, label: string, durationSec: number | null = null): Promise<AudioAsset> {
    const id = uuid(), ext = mime.includes('wav') ? 'wav' : mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : 'webm';
    const file = `audio/files/${id}.${ext}`; await this.store.write(file, bytes);
    const a: AudioAsset = { id, passageId, textVersion, source, mime, file, createdUtc: new Date().toISOString(), label, durationSec };
    const all = await this.index(); all.push(a); await this.save(all); return a;
  }
  async forPassage(passageId: string, textVersion: string) { return (await this.index()).filter((a) => a.passageId === passageId && a.textVersion === textVersion); }
  async stale(textVersion: string) { return (await this.index()).filter((a) => a.textVersion !== textVersion); }
  async remove(id: string) { const all = await this.index(); const a = all.find((x) => x.id === id); if (a) await this.store.remove(a.file); await this.save(all.filter((x) => x.id !== id)); }
  async url(a: AudioAsset): Promise<string | null> {
    const b = await this.store.readBytes(a.file); if (!b) return null;
    return URL.createObjectURL(new Blob([b as BlobPart], { type: a.mime }));
  }
}

/** Microphone recorder (MediaRecorder). Returns bytes + mime. */
export class MicRecorder {
  private rec: MediaRecorder | null = null; private chunks: Blob[] = []; private stream: MediaStream | null = null; startedAt = 0;
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported?.(m)) ?? '';
    this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined); this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data); this.rec.start(1000); this.startedAt = Date.now();
  }
  async stop(): Promise<{ bytes: Uint8Array; mime: string; seconds: number }> {
    const r = this.rec!; const done = new Promise<void>((res) => { r.onstop = () => res(); }); r.stop(); await done;
    this.stream?.getTracks().forEach((t) => t.stop());
    const blob = new Blob(this.chunks, { type: r.mimeType || 'audio/webm' });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type, seconds: (Date.now() - this.startedAt) / 1000 };
  }
}
