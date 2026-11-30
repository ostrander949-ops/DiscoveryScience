import { Emitter } from '../core/emitter';
import { monoNow } from '../core/util';
import type { ConnectionState, DeviceDescriptor, EegProvider, ProviderEvents, StreamKind } from './types';

/**
 * SIMULATED EEG PROVIDER — for development and testing only.
 * Every descriptor, file and report produced from it is labelled simulated.
 * Signal model: per-channel 1/f-like noise (sum of AR(1) processes), a 10 Hz alpha
 * rhythm whose amplitude rises when `eyesClosed` is set, optional injected
 * artifacts (blinks on F5/F6, EMG bursts, motion, packet loss) so the artifact
 * pipeline can be exercised.  It does not model any real brain state.
 */
export interface SimOptions {
  seed?: number; fs?: number; channelNames?: string[];
  blinkRatePerMin?: number; emgBurstRatePerMin?: number; packetLossProb?: number; startOffline?: boolean;
}

export class Rng { // mulberry32 — deterministic for tests
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  gauss(): number { const u = Math.max(1e-12, this.next()), v = this.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
}

export class SimulatedSignal {
  readonly fs: number; readonly names: string[]; private rng: Rng; private n = 0;
  private ar: number[][]; private phase: number[]; eyesClosed = false; motion = false; emgUntil = -1; blinkUntil = -1;
  constructor(opts: SimOptions = {}) {
    this.fs = opts.fs ?? 256; this.names = opts.channelNames ?? ['CP3', 'C3', 'F5', 'PO3', 'PO4', 'F6', 'C4', 'CP4'];
    this.rng = new Rng(opts.seed ?? 1); this.ar = this.names.map(() => [0, 0, 0]); this.phase = this.names.map(() => this.rng.next() * 6.28);
  }
  /** Generate `count` samples for each channel (uV). */
  next(count: number, opts: { blinkProb?: number; emgProb?: number } = {}): number[][] {
    const out = this.names.map(() => new Array<number>(count));
    for (let i = 0; i < count; i++, this.n++) {
      if (opts.blinkProb && this.rng.next() < opts.blinkProb) this.blinkUntil = this.n + Math.round(0.3 * this.fs);
      if (opts.emgProb && this.rng.next() < opts.emgProb) this.emgUntil = this.n + Math.round(1.5 * this.fs);
      const t = this.n / this.fs;
      for (let c = 0; c < this.names.length; c++) {
        const s = this.ar[c];
        s[0] = 0.995 * s[0] + this.rng.gauss() * 1.2;   // slow
        s[1] = 0.95 * s[1] + this.rng.gauss() * 2.0;    // mid
        s[2] = 0.5 * s[2] + this.rng.gauss() * 1.5;     // fast
        const posterior = /^(PO|O|P)/.test(this.names[c]) ? 1.6 : 1;
        const alphaAmp = (this.eyesClosed ? 14 : 5) * posterior;
        let v = s[0] * 0.6 + s[1] + s[2] + alphaAmp * Math.sin(2 * Math.PI * 10 * t + this.phase[c]) + 2.5 * Math.sin(2 * Math.PI * 6 * t + this.phase[c] * 2);
        if (this.n < this.blinkUntil && /^F/.test(this.names[c])) v += 180 * Math.sin((Math.PI * (this.blinkUntil - this.n)) / (0.3 * this.fs));
        if (this.n < this.emgUntil) v += this.rng.gauss() * 25;
        if (this.motion) v += 60 * Math.sin(2 * Math.PI * 0.8 * t);
        out[c][i] = v;
      }
    }
    return out;
  }
}

export class SimulatedProvider implements EegProvider {
  readonly id = 'simulated' as const; readonly simulated = true;
  readonly events = new Emitter<ProviderEvents>();
  readonly signal: SimulatedSignal;
  private timer: ReturnType<typeof setInterval> | null = null; private state: ConnectionState = 'disconnected';
  private startUtc = 0; private emitted = 0; private stream: StreamKind = 'raw'; private opts: SimOptions;
  private aux = 0; dropNext = 0; private battery = 87;
  constructor(opts: SimOptions = {}) { this.opts = opts; this.signal = new SimulatedSignal(opts); }
  device(): DeviceDescriptor {
    return { provider: 'simulated', simulated: true, deviceId: 'SIMULATED-0000', nickname: 'Simulated Crown (no hardware)', model: 'simulated',
      modelVersion: 'sim-1', osVersion: 'n/a', channelNames: [...this.signal.names], channelNamesSource: 'simulated', samplingRate: this.signal.fs, manufacturer: 'Discovery Science simulator' };
  }
  connectionState() { return this.state; }
  private setState(state: ConnectionState, detail?: string) { this.state = state; this.events.emit('connection', { state, atUtcMs: Date.now(), detail }); }
  async start(stream: StreamKind): Promise<void> {
    this.stream = stream; this.startUtc = Date.now(); this.emitted = 0; this.setState('online', 'simulated');
    const fs = this.signal.fs, per = 16;
    this.timer = setInterval(() => this.tick(per, fs), 125);
  }
  /** Emit whatever epochs are due (wall-clock paced, so throttled timers still produce the right sample count). */
  tick(per: number, fs: number) {
    const due = Math.floor(((Date.now() - this.startUtc) / 1000) * fs / per);
    while (this.emitted < due) {
      const deviceStartMs = this.startUtc + (this.emitted * per * 1000) / fs;
      const data = this.signal.next(per, { blinkProb: (this.opts.blinkRatePerMin ?? 3) / 60 / fs, emgProb: (this.opts.emgBurstRatePerMin ?? 0.5) / 60 / fs });
      this.emitted++;
      if (this.dropNext > 0) { this.dropNext--; continue; }
      if (this.opts.packetLossProb && Math.random() < this.opts.packetLossProb) continue;
      this.events.emit('epoch', { kind: this.stream, channelNames: [...this.signal.names], samplingRate: fs, deviceStartMs, data,
        notch: this.stream === 'raw' ? 'simulated' : undefined, receivedUtcMs: Date.now(), receivedMonoMs: monoNow() });
    }
    if (++this.aux % 2 === 0) {
      const now = Date.now();
      this.events.emit('accel', { deviceMs: now, receivedUtcMs: now, x: 0, y: 0, z: 1, pitch: this.signal.motion ? 8 * Math.sin(now / 300) : 0.2, roll: 0.1, acceleration: 1, inclination: 0 });
    }
    if (this.aux % 8 === 0) {
      const byChannel: Record<string, { status: string; standardDeviation: number }> = {};
      this.signal.names.forEach((n) => { byChannel[n] = { status: this.signal.motion ? 'bad' : 'great', standardDeviation: 6 }; });
      this.events.emit('quality', { receivedUtcMs: Date.now(), byChannel, version: 'simulated' });
      this.events.emit('metric', { receivedUtcMs: Date.now(), metric: 'calm', probability: this.signal.eyesClosed ? 0.6 : 0.3 });
      this.events.emit('metric', { receivedUtcMs: Date.now(), metric: 'focus', probability: 0.4 });
    }
    if (this.aux % 240 === 0) this.events.emit('status', { receivedUtcMs: Date.now(), battery: (this.battery -= 0.1), charging: false, state: 'online', sleepMode: false, ssid: 'simulated' });
  }
  /** Simulate a connection loss of `ms` milliseconds (samples during the gap are never emitted). */
  simulateDropout(ms: number) { this.dropNext = Math.ceil((ms / 1000) * this.signal.fs / 16); this.setState('stalled', 'simulated dropout'); setTimeout(() => this.setState('online', 'simulated recovery'), ms); }
  async stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.setState('disconnected'); }
  async addMarker(): Promise<boolean> { return false; }
}
