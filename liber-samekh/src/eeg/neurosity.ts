import { Emitter } from '../core/emitter';
import { monoNow } from '../core/util';
import type { ConnectionState, DeviceDescriptor, EegProvider, ProviderEvents, StreamKind } from './types';
import { validateChannels } from './types';

/**
 * Neurosity Crown provider, written against @neurosity/sdk 7.5.1 (types inspected
 * in node_modules/@neurosity/sdk/dist/types).  Streaming mode: Wi-Fi (cloud).
 *
 * Bluetooth: the SDK's Bluetooth path needs a WebBluetoothTransport (navigator.bluetooth)
 * or a React Native BLE transport.  Android System WebView does not implement Web
 * Bluetooth, so this build streams over Wi-Fi only; see KNOWN_LIMITATIONS.md.
 *
 * Credentials are never hard-coded or written to app storage by this class.  The
 * SDK keeps its own Firebase auth session (IndexedDB inside the app sandbox) so a
 * user who signed in once is restored on next launch; "Sign out" ends it.
 *
 * HARDWARE VALIDATION OUTSTANDING: this code has not been run against a physical Crown.
 */
type Sub = { unsubscribe(): void };
type SdkModule = typeof import('@neurosity/sdk');
type Neurosity = InstanceType<SdkModule['Neurosity']>;

export interface NeurosityDeviceSummary { deviceId: string; deviceNickname: string; model: string; modelVersion: string; channelNames: string[]; samplingRate: number; }

export class NeurosityProvider implements EegProvider {
  readonly id = 'neurosity' as const; readonly simulated = false;
  readonly events = new Emitter<ProviderEvents>();
  private sdk: Neurosity | null = null; private subs: Sub[] = []; private info: DeviceDescriptor | null = null;
  private state: ConnectionState = 'disconnected'; private stream: StreamKind = 'raw';
  private lastEpochMono = 0; private watchdog: ReturnType<typeof setInterval> | null = null; private restarts = 0;
  private statusSub: Sub | null = null;

  private async client(): Promise<Neurosity> {
    if (this.sdk) return this.sdk;
    const mod: SdkModule = await import('@neurosity/sdk');
    this.sdk = new mod.Neurosity({ autoSelectDevice: false, timesync: true });
    return this.sdk;
  }
  /** Resolves with true if a previous SDK auth session was restored. */
  async restoreSession(timeoutMs = 4000): Promise<boolean> {
    const sdk = await this.client();
    return new Promise((resolve) => {
      let done = false; const t = setTimeout(() => { if (!done) { done = true; s.unsubscribe(); resolve(false); } }, timeoutMs);
      const s = sdk.onAuthStateChanged().subscribe((user: unknown) => { if (done) return; done = true; clearTimeout(t); setTimeout(() => s.unsubscribe()); resolve(!!user); });
    });
  }
  async login(email: string, password: string): Promise<void> {
    const sdk = await this.client();
    await sdk.login({ email, password });
    this.log('info', 'Signed in to Neurosity.');
  }
  async logout(): Promise<void> { if (this.sdk) await this.sdk.logout(); this.info = null; this.log('info', 'Signed out.'); }
  async listDevices(): Promise<NeurosityDeviceSummary[]> {
    const sdk = await this.client(); const ds = await sdk.getDevices();
    return ds.map((d) => ({ deviceId: d.deviceId, deviceNickname: d.deviceNickname, model: d.modelName || d.model, modelVersion: d.modelVersion, channelNames: d.channelNames, samplingRate: d.samplingRate }));
  }
  async selectDevice(deviceId: string): Promise<DeviceDescriptor> {
    const sdk = await this.client();
    const d = await sdk.selectDevice((devices) => { const m = devices.find((x) => x.deviceId === deviceId); if (!m) throw new Error('Device not found on this account'); return m; });
    const info = await sdk.getInfo().catch(() => d);
    const v = validateChannels(info.channelNames);
    if (!v.ok) throw new Error(v.message);
    this.log('info', v.message);
    this.info = { provider: 'neurosity', simulated: false, deviceId: info.deviceId, nickname: info.deviceNickname, model: info.modelName || info.model,
      modelVersion: info.modelVersion, osVersion: info.osVersion, channelNames: [...info.channelNames], channelNamesSource: 'device_metadata',
      samplingRate: info.samplingRate, manufacturer: info.manufacturer };
    this.watchStatus();
    return this.info;
  }
  device() { return this.info; }
  connectionState() { return this.state; }
  private setState(state: ConnectionState, detail?: string) { if (state === this.state && !detail) return; this.state = state; this.events.emit('connection', { state, atUtcMs: Date.now(), detail }); }
  private log(level: 'info' | 'warn' | 'error', message: string) { this.events.emit('log', { level, message }); }

  private watchStatus() {
    this.statusSub?.unsubscribe();
    this.statusSub = this.sdk!.status().subscribe((s) => {
      this.events.emit('status', { receivedUtcMs: Date.now(), battery: s.battery ?? null, charging: s.charging ?? null, state: String(s.state), sleepMode: s.sleepMode ?? null, ssid: s.ssid ?? null });
      if (String(s.state) === 'online') { if (this.state !== 'online' && this.subs.length) this.setState('online', 'device online'); }
      else this.setState('offline', `device state: ${s.state}`);
    });
  }

  async start(stream: StreamKind): Promise<void> {
    const sdk = await this.client(); if (!this.info) throw new Error('Select a device first');
    this.stream = stream; this.stopSubs(); this.setState('connecting');
    this.subs.push(sdk.brainwaves(stream).subscribe({
      next: (e: any) => {
        this.lastEpochMono = monoNow(); if (this.state !== 'online') this.setState('online', 'data flowing');
        const info = e.info ?? {};
        this.events.emit('epoch', { kind: stream, channelNames: info.channelNames ?? this.info!.channelNames, samplingRate: info.samplingRate ?? this.info!.samplingRate,
          deviceStartMs: Number(info.startTime), data: e.data, notch: info.notchFrequency, receivedUtcMs: Date.now(), receivedMonoMs: this.lastEpochMono });
      },
      error: (err: unknown) => { this.log('error', `brainwaves stream error: ${String(err)}`); this.setState('reconnecting', 'stream error'); },
    }));
    this.subs.push(sdk.signalQuality().subscribe((q) => {
      const byChannel: Record<string, { status: string; standardDeviation: number | null }> = {};
      for (const [k, v] of Object.entries(q)) byChannel[k] = { status: v.status, standardDeviation: v.standardDeviation };
      this.events.emit('quality', { receivedUtcMs: Date.now(), byChannel, version: 'v1' });
    }));
    this.subs.push(sdk.accelerometer().subscribe((a) => this.events.emit('accel', { deviceMs: a.timestamp, receivedUtcMs: Date.now(), x: a.x, y: a.y, z: a.z, pitch: a.pitch, roll: a.roll, acceleration: a.acceleration, inclination: a.inclination })));
    this.subs.push(sdk.focus().subscribe((m) => this.events.emit('metric', { receivedUtcMs: Date.now(), metric: 'focus', probability: m.probability })));
    this.subs.push(sdk.calm().subscribe((m) => this.events.emit('metric', { receivedUtcMs: Date.now(), metric: 'calm', probability: m.probability })));
    this.subs.push(sdk.brainwaves('powerByBand').subscribe((p) => this.events.emit('deviceBands', { receivedUtcMs: Date.now(), label: 'powerByBand', payload: p })));
    this.lastEpochMono = monoNow();
    this.watchdog = setInterval(() => this.checkStall(), 1000);
  }
  /** No epoch for 3 s => stalled; for 10 s => resubscribe (automatic reconnection). */
  private checkStall() {
    const gap = monoNow() - this.lastEpochMono;
    if (gap > 3000 && this.state === 'online') this.setState('stalled', `no data for ${(gap / 1000).toFixed(1)} s`);
    if (gap > 10000 && this.restarts < 1000) {
      this.restarts++; this.log('warn', `Re-subscribing after ${(gap / 1000).toFixed(0)} s without data (attempt ${this.restarts}).`);
      const s = this.stream; this.lastEpochMono = monoNow(); this.setState('reconnecting', 'resubscribing');
      this.start(s).catch((e) => this.log('error', String(e)));
    }
  }
  private stopSubs() { this.subs.forEach((s) => s.unsubscribe()); this.subs = []; if (this.watchdog) clearInterval(this.watchdog); this.watchdog = null; }
  async stop(): Promise<void> { this.stopSubs(); this.setState('disconnected'); }
  async addMarker(label: string): Promise<boolean> {
    try { await this.sdk?.addMarker(label); return true; } catch { return false; }
  }
}
