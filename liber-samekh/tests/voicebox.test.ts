import { afterEach, describe, expect, it, vi } from 'vitest';
import { clipKey, listVoices, normaliseBase, synthesize, VoiceboxNarrator } from '../src/audio/voicebox';
import { MemoryFileStore } from '../src/session/filestore';

describe('Voicebox client', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('normalises the computer address', () => {
    expect(normaliseBase('192.168.1.20')).toBe('http://192.168.1.20:17493');
    expect(normaliseBase('http://192.168.1.20:17493/')).toBe('http://192.168.1.20:17493');
    expect(normaliseBase('mypc.local:9000')).toBe('http://mypc.local:9000');
  });
  it('cache key changes with voice or wording only', () => {
    expect(clipKey('Monty', 'a')).toBe(clipKey('monty', 'a')); expect(clipKey('Monty', 'a')).not.toBe(clipKey('Monty', 'b'));
  });
  it('lists voices and requests speech in the OpenAI-compatible shape, falling back to WAV', async () => {
    const calls: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
      calls.push({ url, body: init.body && JSON.parse(init.body) });
      if (url.endsWith('/v1/audio/voices')) return new Response(JSON.stringify({ data: [{ id: 'p1', name: 'Monty' }] }), { status: 200 });
      const b = JSON.parse(init.body);
      if (b.response_format === 'mp3') return new Response(JSON.stringify({ error: { message: "response_format 'mp3' is not supported" } }), { status: 400 });
      return new Response(new Uint8Array([82, 73, 70, 70]), { status: 200, headers: { 'content-type': 'audio/wav' } });
    }));
    expect(await listVoices('10.0.0.5')).toEqual([{ id: 'p1', name: 'Monty' }]);
    const r = await synthesize('10.0.0.5', 'Monty', 'Thee I invoke, the Bornless One.');
    expect(r.mime).toBe('audio/wav'); expect([...r.bytes]).toEqual([82, 73, 70, 70]);
    const speech = calls.filter((c) => c.url.endsWith('/v1/audio/speech'));
    expect(speech[0].body).toMatchObject({ model: 'tts-1', voice: 'Monty', input: 'Thee I invoke, the Bornless One.' });
    // the narrator caches: a second request for the same text makes no network call
    (globalThis as any).URL.createObjectURL = () => 'blob:x';
    const n = new VoiceboxNarrator(new MemoryFileStore(), () => '10.0.0.5', () => 'Monty');
    await n.get('Same words', 'x'); const before = calls.length; await n.get('Same words', 'x');
    expect(calls.length).toBe(before);
  });
});
