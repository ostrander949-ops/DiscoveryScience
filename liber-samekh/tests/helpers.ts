import { Emitter } from '../src/core/emitter';
import { SimulatedSignal } from '../src/eeg/simulated';
import type { DeviceDescriptor, EegProvider, ProviderEvents, StreamKind } from '../src/eeg/types';
import { MemoryFileStore } from '../src/session/filestore';
import { SessionRecorder } from '../src/session/recorder';
import { protocolById } from '../src/session/protocols';

/** A provider the test drives synchronously (no timers). */
export class ManualProvider implements EegProvider {
  readonly id = 'simulated' as const; readonly simulated = true; readonly events = new Emitter<ProviderEvents>();
  sig: SimulatedSignal; t0 = Date.UTC(2026, 10, 28, 20, 0, 0); n = 0;
  constructor(seed = 7, names?: string[]) { this.sig = new SimulatedSignal({ seed, channelNames: names }); }
  device(): DeviceDescriptor { return { provider: 'simulated', simulated: true, deviceId: 'TEST', nickname: 'test', model: 'sim', modelVersion: '1', osVersion: '-', channelNames: this.sig.names, channelNamesSource: 'simulated', samplingRate: 256, manufacturer: 'test' }; }
  connectionState() { return 'online' as const; }
  async start(_s: StreamKind) {} async stop() {} async addMarker() { return false; }
  /** Emit `seconds` of data as 16-sample epochs; `drop` = set of epoch numbers to skip (simulated loss). */
  emit(seconds: number, drop: Set<number> = new Set(), opts: { blinkProb?: number; emgProb?: number } = {}) {
    const epochs = Math.round((seconds * 256) / 16);
    for (let e = 0; e < epochs; e++, this.n++) {
      const data = this.sig.next(16, opts);
      if (drop.has(this.n)) continue;
      this.events.emit('epoch', { kind: 'raw', channelNames: this.sig.names, samplingRate: 256, deviceStartMs: this.t0 + (this.n * 16 * 1000) / 256, data, receivedUtcMs: this.t0 + (this.n * 16 * 1000) / 256 + 40, receivedMonoMs: this.n * 62.5 });
    }
  }
}

export async function recordProtocol(protocolId: string, scale = 1, seed = 7) {
  const store = new MemoryFileStore(); const prov = new ManualProvider(seed); const rec = new SessionRecorder(store, prov, `test-${protocolId}-${seed}`);
  const p = protocolById(protocolId);
  await rec.begin({ protocolId: p.id, protocolTitle: p.title, condition: p.condition, textVersion: 'test', stream: 'raw', lineHz: 60, location: null });
  for (const ph of p.phases) {
    rec.setContext({ phase: ph.kind, eyes: ph.eyes, section: ph.kind === 'reading' ? 'I.A' : '' });
    prov.sig.eyesClosed = ph.eyes === 'closed';
    prov.emit((ph.seconds ?? 60) * scale);
  }
  const m = await rec.finish();
  return { store, prov, rec, manifest: m };
}
