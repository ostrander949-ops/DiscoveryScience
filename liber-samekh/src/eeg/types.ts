import { Emitter } from '../core/emitter';

export type StreamKind = 'raw' | 'rawUnfiltered';
export type ConnectionState = 'disconnected' | 'connecting' | 'online' | 'stalled' | 'offline' | 'reconnecting';

export interface EegEpoch {
  kind: StreamKind;
  channelNames: string[];
  samplingRate: number;
  /** Device timestamp of the first sample (ms since epoch, device clock, timesync-corrected when available). */
  deviceStartMs: number;
  /** data[channel][sample], microvolts. */
  data: number[][];
  notch?: string;
  receivedUtcMs: number;
  receivedMonoMs: number;
}
export interface SignalQualitySample {
  receivedUtcMs: number;
  byChannel: Record<string, { status: string; standardDeviation: number | null; score?: number | null }>;
  overallScore?: number | null;
  version: 'v1' | 'v2' | 'simulated';
}
export interface AccelSample { deviceMs: number; receivedUtcMs: number; x: number; y: number; z: number; pitch: number; roll: number; acceleration: number; inclination: number; }
export interface DeviceStatusSample { receivedUtcMs: number; battery: number | null; charging: boolean | null; state: string; sleepMode: boolean | null; ssid?: string | null; }
export interface MetricSample { receivedUtcMs: number; probability: number; metric: 'focus' | 'calm'; }
export interface DeviceBandSample { receivedUtcMs: number; label: 'powerByBand' | 'psd'; payload: unknown; }

export interface DeviceDescriptor {
  provider: 'neurosity' | 'simulated';
  simulated: boolean;
  deviceId: string; nickname: string; model: string; modelVersion: string; osVersion: string;
  channelNames: string[]; channelNamesSource: 'device_metadata' | 'simulated';
  samplingRate: number; manufacturer: string;
}

export interface ProviderEvents extends Record<string, unknown> {
  epoch: EegEpoch;
  quality: SignalQualitySample;
  accel: AccelSample;
  status: DeviceStatusSample;
  metric: MetricSample;
  deviceBands: DeviceBandSample;
  connection: { state: ConnectionState; atUtcMs: number; detail?: string };
  log: { level: 'info' | 'warn' | 'error'; message: string };
}

export interface EegProvider {
  readonly id: 'neurosity' | 'simulated';
  readonly simulated: boolean;
  readonly events: Emitter<ProviderEvents>;
  device(): DeviceDescriptor | null;
  connectionState(): ConnectionState;
  /** Begin streaming the chosen raw stream and all auxiliary streams. */
  start(stream: StreamKind): Promise<void>;
  stop(): Promise<void>;
  /** Device-side marker where supported (Neurosity addMarker); always also logged locally by the recorder. */
  addMarker(label: string): Promise<boolean>;
}

/** Canonical Crown montage, used ONLY to validate what the device reports; never assumed. */
export const KNOWN_CROWN_CHANNELS = ['CP3', 'C3', 'F5', 'PO3', 'PO4', 'F6', 'C4', 'CP4'];

export function validateChannels(names: string[]): { ok: boolean; message: string } {
  if (!Array.isArray(names) || names.length === 0) return { ok: false, message: 'Device reported no channel names.' };
  if (new Set(names).size !== names.length) return { ok: false, message: `Duplicate channel names: ${names.join(',')}` };
  const unknown = names.filter((n) => !KNOWN_CROWN_CHANNELS.includes(n));
  if (names.length !== 8 || unknown.length)
    return { ok: true, message: `Non-standard montage reported (${names.join(', ')}); analysis uses the reported order.` };
  return { ok: true, message: `Channel order from device metadata: ${names.join(', ')}` };
}
