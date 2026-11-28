import { describe, expect, it } from 'vitest';
import { ManualProvider, recordProtocol } from './helpers';
import { MemoryFileStore } from '../src/session/filestore';
import { SessionRecorder } from '../src/session/recorder';
import { analyzeSession, loadSession, recoverIncomplete } from '../src/session/analysis';

describe('Session recorder', () => {
  it('records every sample incrementally with phase tags and builds valid baselines', async () => {
    const { store, manifest } = await recordProtocol('brief10', 0.5);
    expect(manifest.status).toBe('complete');
    expect(manifest.counts.samplesReceived).toBe(5 * 60 * 256); // half of 10 min
    expect(manifest.counts.samplesMissing).toBe(0);
    const parts = await store.list(`sessions/${manifest.sessionId}/raw`);
    let rows = 0;
    for (const p of parts) rows += ((await store.readText(`sessions/${manifest.sessionId}/raw/${p}`))!.trim().split('\n').length - 1);
    expect(rows).toBe(manifest.counts.samplesReceived);
    const s = (await loadSession(store, manifest.sessionId))!;
    const sum = analyzeSession(s);
    expect(sum.baselines.eyesClosed?.sufficient).toBe(true);
    expect(sum.windows.total).toBeGreaterThan(100);
    // simulated alpha is stronger with eyes closed -> contemplation alpha z should be near 0 vs EC baseline,
    // and the reading (eyes open) phase compared with the EO baseline also near 0
    const zc = sum.phases.find((p) => p.phase === 'contemplation')!.zMean.alpha!;
    expect(Math.abs(zc)).toBeLessThan(1.5);
    const events = s.events.map((e) => e.trial_type);
    for (const t of ['session_start', 'baseline_eo_start', 'baseline_ec_start', 'reading_start', 'historical_section_displayed', 'contemplation_start', 'recovery_start', 'session_end']) expect(events).toContain(t);
  });

  it('detects missing samples from device timestamps and marks the interruption', async () => {
    const store = new MemoryFileStore(), prov = new ManualProvider(3), rec = new SessionRecorder(store, prov, 'gap');
    await rec.begin({ protocolId: 'manual', protocolTitle: 'm', condition: 'manual', textVersion: 't', stream: 'raw', lineHz: 60, location: null });
    rec.setContext({ phase: 'manual' });
    prov.emit(30, new Set([100, 101, 102, 103, 104])); // drop 5 epochs = 80 samples
    const m = await rec.finish();
    expect(m.counts.samplesMissing).toBe(80);
    expect(m.counts.samplesReceived + 80).toBe(m.expectedSamples);
    const s = (await loadSession(store, 'gap'))!;
    expect(s.events.some((e) => e.trial_type === 'missing_samples' && e.value.startsWith('80 samples'))).toBe(true);
    expect(s.windows.some((w) => w.flags.some((f) => f.code === 'missing_samples' && f.level === 'detected'))).toBe(true);
  });

  it('drops duplicated packets without double-counting', async () => {
    const store = new MemoryFileStore(), prov = new ManualProvider(4), rec = new SessionRecorder(store, prov, 'dup');
    await rec.begin({ protocolId: 'manual', protocolTitle: 'm', condition: 'manual', textVersion: 't', stream: 'raw', lineHz: 60, location: null });
    let last: any = null; prov.events.on('epoch', (e) => { last = e; });
    prov.emit(5); prov.events.emit('epoch', last); // replay final packet
    const m = await rec.finish();
    expect(m.counts.duplicatesDropped).toBe(16); expect(m.counts.samplesReceived).toBe(5 * 256);
  });

  it('remaps channels by name when the device reports a different order', async () => {
    const store = new MemoryFileStore(), prov = new ManualProvider(5), rec = new SessionRecorder(store, prov, 'order');
    await rec.begin({ protocolId: 'manual', protocolTitle: 'm', condition: 'manual', textVersion: 't', stream: 'raw', lineHz: 60, location: null });
    const names = prov.sig.names, rev = [...names].reverse();
    prov.events.emit('epoch', { kind: 'raw', channelNames: rev, samplingRate: 256, deviceStartMs: prov.t0, data: rev.map((_, i) => Array(16).fill(rev.length - 1 - i)), receivedUtcMs: prov.t0, receivedMonoMs: 0 });
    await rec.finish();
    const csv = (await store.readText('sessions/order/raw/eeg_raw_0000.csv'))!.split('\n');
    const header = csv[0].split(','), row = csv[1].split(',');
    names.forEach((n, i) => expect(Number(row[header.indexOf(`${n}_uV`)])).toBe(i));
  });

  it('recovers an interrupted session from what is on disk', async () => {
    const store = new MemoryFileStore(), prov = new ManualProvider(6), rec = new SessionRecorder(store, prov, 'crash');
    await rec.begin({ protocolId: 'manual', protocolTitle: 'm', condition: 'manual', textVersion: 't', stream: 'raw', lineHz: 60, location: null });
    rec.setContext({ phase: 'manual' }); prov.emit(20);
    await rec.saveManifest(); // last periodic save, then the "app is killed"
    prov.emit(4); await (rec as any).out.flush();
    const ids = await recoverIncomplete(store, null);
    expect(ids).toEqual(['crash']);
    const s = (await loadSession(store, 'crash'))!;
    expect(s.manifest.status).toBe('recovered_incomplete');
    expect(s.manifest.counts.samplesReceived).toBe(24 * 256);
  });

  it('long-duration recording keeps memory bounded (ring buffer) and rotates raw parts', async () => {
    const store = new MemoryFileStore(), prov = new ManualProvider(8), rec = new SessionRecorder(store, prov, 'long');
    await rec.begin({ protocolId: 'manual', protocolTitle: 'm', condition: 'manual', textVersion: 't', stream: 'raw', lineHz: 60, location: null });
    rec.setContext({ phase: 'manual' }); prov.emit(16 * 60); // 16 minutes
    const m = await rec.finish();
    expect(m.counts.rawParts).toBe(Math.ceil((16 * 60 * 256) / 60000));
    expect((rec as any).ring[0].length).toBe(8 * 256);
  });
});
