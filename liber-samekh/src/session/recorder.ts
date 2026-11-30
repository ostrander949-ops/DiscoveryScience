import { Emitter } from '../core/emitter';
import { isoUtc, monoNow, std, uuid } from '../core/util';
import { analyzeWindow, AnalysisConfig, defaultAnalysis, deviceQualityScore, WindowFeatures, BAND_KEYS_FOR_Z } from '../dsp/analyzer';
import { Baseline, buildBaseline, zScore } from '../dsp/zscore';
import type { AccelSample, ConnectionState, DeviceDescriptor, EegEpoch, EegProvider, SignalQualitySample, StreamKind } from '../eeg/types';
import { BufferedAppender, FileStore } from './filestore';

export const APP_VERSION = '1.2.0';
export const RAW_ROWS_PER_PART = 60000; // ~3.9 min at 256 Hz: bounds memory when exporting

export interface SessionEvent {
  onset_s: number; duration_s: number; trial_type: string; value: string; phase: string; section: string;
  utc: string; monotonic_ms: number; device_sample_index: number | null; source: 'actual' | 'user' | 'system' | 'device';
}
export interface SessionManifest {
  schema: 'discoveryscience.libersamekh.session/1';
  sessionId: string; appVersion: string; status: 'recording' | 'complete' | 'recovered_incomplete';
  protocolId: string; protocolTitle: string; condition: string; textVersion: string;
  startedUtc: string; endedUtc: string | null; timezone: string;
  device: DeviceDescriptor; simulated: boolean; stream: StreamKind; lineHz: 50 | 60;
  channelNames: string[]; samplingRate: number;
  counts: { samplesReceived: number; packetsReceived: number; samplesMissing: number; duplicatesDropped: number; windows: number; rawParts: number; interruptions: number };
  durationSec: number; expectedSamples: number;
  analysis: AnalysisConfig;
  historicalSections: string[]; location: { lat: number; lon: number; source: string } | null;
  notes: string;
  updatedUtc: string;
}
export interface RecorderContext { phase: string; section: string; eyes: 'open' | 'closed' | 'unknown'; speech: boolean; }

export interface RecorderEvents extends Record<string, unknown> {
  window: WindowFeatures; event: SessionEvent; stats: { samples: number; missing: number; elapsed: number; state: ConnectionState };
  baseline: Baseline;
}

/**
 * Session recorder.  Writes every received sample to disk incrementally
 * (BufferedAppender, flushed every second), keeps only an 8-second ring buffer
 * in memory for analysis, and records ACTUAL events with three clocks:
 * device time, receipt (UTC) time and the monotonic clock.
 */
export class SessionRecorder {
  readonly id: string; readonly dir: string; readonly events = new Emitter<RecorderEvents>();
  manifest!: SessionManifest; windows: WindowFeatures[] = [];
  private out: BufferedAppender; private ctx: RecorderContext = { phase: 'setup', section: '', eyes: 'unknown', speech: false };
  private names: string[] = []; private fs = 256; private analysis!: AnalysisConfig;
  private ring: Float64Array[] = []; private ringIdx: Float64Array = new Float64Array(0); private ringSize = 0;
  private firstDeviceMs: number | null = null; private lastDeviceIdx = -1; private sampleIndex = 0; private packetIndex = 0;
  private nextWindowStart = 0; private startMono = 0; private startUtc = 0; private rawRowsInPart = 0;
  private latestQuality: SignalQualitySample | null = null; private accel: AccelSample[] = []; private focus: number | null = null; private calm: number | null = null;
  private state: ConnectionState = 'online'; private unsubs: (() => void)[] = []; private manifestTimer: ReturnType<typeof setInterval> | null = null;
  private phaseLog: { fromIdx: number; ctx: RecorderContext }[] = [];
  private baselines: { eo: Baseline | null; ec: Baseline | null; all: Baseline | null } = { eo: null, ec: null, all: null };
  private channelOrderWarned = false; private stopped = false; private lastStatsMono = 0;

  constructor(private store: FileStore, private provider: EegProvider, id?: string) {
    this.id = id ?? uuid(); this.dir = `sessions/${this.id}`; this.out = new BufferedAppender(store);
  }

  async begin(opts: { protocolId: string; protocolTitle: string; condition: string; textVersion: string; stream: StreamKind; lineHz: 50 | 60; location: SessionManifest['location'] }) {
    const dev = this.provider.device(); if (!dev) throw new Error('No device');
    this.names = [...dev.channelNames]; this.fs = dev.samplingRate || 256;
    this.analysis = defaultAnalysis(this.fs, opts.stream, opts.lineHz);
    this.ringSize = Math.round(this.fs * 8);
    this.ring = this.names.map(() => new Float64Array(this.ringSize).fill(NaN)); this.ringIdx = new Float64Array(this.ringSize).fill(-1);
    this.startMono = monoNow(); this.startUtc = Date.now();
    this.manifest = {
      schema: 'discoveryscience.libersamekh.session/1', sessionId: this.id, appVersion: APP_VERSION, status: 'recording',
      protocolId: opts.protocolId, protocolTitle: opts.protocolTitle, condition: opts.condition, textVersion: opts.textVersion,
      startedUtc: isoUtc(this.startUtc), endedUtc: null, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      device: dev, simulated: dev.simulated, stream: opts.stream, lineHz: opts.lineHz, channelNames: this.names, samplingRate: this.fs,
      counts: { samplesReceived: 0, packetsReceived: 0, samplesMissing: 0, duplicatesDropped: 0, windows: 0, rawParts: 0, interruptions: 0 },
      durationSec: 0, expectedSamples: 0, analysis: this.analysis, historicalSections: [], location: opts.location, notes: '', updatedUtc: isoUtc(Date.now()),
    };
    await this.store.write(`${this.dir}/manifest.json`, JSON.stringify(this.manifest, null, 1));
    this.out.append(`${this.dir}/signal_quality.csv`, ['timestamp_utc', 'elapsed_seconds', 'version', ...this.names.flatMap((n) => [`${n}_status`, `${n}_sd`]), 'overall_score'].join(',') + '\n');
    this.out.append(`${this.dir}/accelerometer.csv`, 'timestamp_device_utc,timestamp_receipt_utc,elapsed_seconds,x_g,y_g,z_g,pitch_deg,roll_deg,acceleration,inclination\n');
    this.out.append(`${this.dir}/device_metrics.csv`, 'timestamp_utc,elapsed_seconds,metric,value,source\n');
    const p = this.provider.events;
    this.unsubs.push(p.on('epoch', (e) => this.onEpoch(e)), p.on('quality', (q) => this.onQuality(q)), p.on('accel', (a) => this.onAccel(a)),
      p.on('metric', (m) => { if (m.metric === 'focus') this.focus = m.probability; else this.calm = m.probability; this.out.append(`${this.dir}/device_metrics.csv`, `${isoUtc(m.receivedUtcMs)},${this.elapsed().toFixed(3)},${m.metric},${m.probability},manufacturer_derived\n`); }),
      p.on('status', (s) => this.out.append(`${this.dir}/device_metrics.csv`, `${isoUtc(s.receivedUtcMs)},${this.elapsed().toFixed(3)},battery,${s.battery ?? ''},device_status\n`)),
      p.on('connection', (c) => this.onConnection(c.state, c.detail)));
    this.manifestTimer = setInterval(() => void this.saveManifest(), 10000);
    this.mark('session_start', `${opts.protocolTitle}${dev.simulated ? ' [SIMULATED DEVICE]' : ''}`, 'system');
  }

  elapsed() { return (monoNow() - this.startMono) / 1000; }
  context() { return { ...this.ctx }; }

  /** Change phase / section; logs an ACTUAL event at the moment it happens. */
  setContext(next: Partial<RecorderContext>, label?: string) {
    const prev = this.ctx; this.ctx = { ...this.ctx, ...next };
    this.phaseLog.push({ fromIdx: this.lastDeviceIdx + 1, ctx: { ...this.ctx } });
    if (next.phase && next.phase !== prev.phase) {
      if (prev.phase !== 'setup') this.mark(`${prev.phase}_end`, prev.phase, 'actual');
      this.mark(`${next.phase}_start`, label ?? next.phase, 'actual');
      if (prev.phase === 'baseline_ec' || prev.phase === 'baseline_eo') this.rebuildBaselines();
    }
    if (next.section !== undefined && next.section !== prev.section && next.section) {
      this.mark('historical_section_displayed', next.section, 'actual');
      if (!this.manifest.historicalSections.includes(next.section)) this.manifest.historicalSections.push(next.section);
    }
    if (next.speech !== undefined && next.speech !== prev.speech) this.mark(next.speech ? 'speech_start' : 'speech_end', label ?? '', 'actual');
  }

  mark(type: string, value = '', source: SessionEvent['source'] = 'actual', duration = 0): SessionEvent {
    const ev: SessionEvent = { onset_s: Number(this.elapsed().toFixed(4)), duration_s: duration, trial_type: type, value: value.replace(/[\t\n]/g, ' '),
      phase: this.ctx.phase, section: this.ctx.section, utc: isoUtc(Date.now()), monotonic_ms: Number(monoNow().toFixed(3)),
      device_sample_index: this.lastDeviceIdx >= 0 ? this.lastDeviceIdx : null, source };
    this.out.append(`${this.dir}/events.jsonl`, JSON.stringify(ev) + '\n');
    this.events.emit('event', ev);
    if (source === 'user' || type.startsWith('session_') || type.endsWith('_start')) void this.provider.addMarker(type).catch(() => undefined);
    return ev;
  }

  private onConnection(state: ConnectionState, detail?: string) {
    const prev = this.state; this.state = state;
    if (prev === 'online' && state !== 'online') { this.manifest.counts.interruptions++; this.mark('signal_interruption', `${state}${detail ? ': ' + detail : ''}`, 'device'); }
    if (prev !== 'online' && state === 'online') this.mark('signal_recovered', detail ?? '', 'device');
  }
  private onQuality(q: SignalQualitySample) {
    this.latestQuality = q;
    const cols = this.names.flatMap((n) => [q.byChannel[n]?.status ?? '', q.byChannel[n]?.standardDeviation ?? '']);
    this.out.append(`${this.dir}/signal_quality.csv`, [isoUtc(q.receivedUtcMs), this.elapsed().toFixed(3), q.version, ...cols, q.overallScore ?? ''].join(',') + '\n');
  }
  private onAccel(a: AccelSample) {
    this.accel.push(a); while (this.accel.length && this.accel[0].receivedUtcMs < a.receivedUtcMs - 8000) this.accel.shift();
    this.out.append(`${this.dir}/accelerometer.csv`, [isoUtc(a.deviceMs), isoUtc(a.receivedUtcMs), this.elapsed().toFixed(3), a.x, a.y, a.z, a.pitch, a.roll, a.acceleration, a.inclination].join(',') + '\n');
  }

  private rawPath() { return `${this.dir}/raw/eeg_raw_${String(this.manifest.counts.rawParts).padStart(4, '0')}.csv`; }
  private rawHeader() {
    return ['sample_index', 'device_sample_index', 'packet_index', 'timestamp_device_utc_ms', 'timestamp_receipt_utc_ms', 'monotonic_ms', 'elapsed_seconds',
      'phase', 'historical_section', 'connection_state', ...this.names.map((n) => `${n}_uV`), 'signal_quality_score', 'movement_flag'].join(',') + '\n';
  }

  onEpoch(e: EegEpoch) {
    if (this.stopped) return;
    const n = e.data[0]?.length ?? 0; if (!n) return;
    let order = e.channelNames.map((c) => this.names.indexOf(c));
    if (e.channelNames.join() !== this.names.join()) {
      if (!this.channelOrderWarned) { this.channelOrderWarned = true; this.mark('channel_order_mismatch', `device: ${e.channelNames.join('|')} session: ${this.names.join('|')}; remapped by name`, 'system'); }
    } else order = this.names.map((_, i) => i);
    const fs = e.samplingRate || this.fs;
    if (this.firstDeviceMs === null) this.firstDeviceMs = e.deviceStartMs;
    let idx0 = Math.round(((e.deviceStartMs - this.firstDeviceMs) * fs) / 1000);
    if (idx0 <= this.lastDeviceIdx) { // overlapping / duplicate packet: keep only new samples
      const dup = this.lastDeviceIdx - idx0 + 1;
      if (dup >= n) { this.manifest.counts.duplicatesDropped += n; return; }
      this.manifest.counts.duplicatesDropped += dup;
      e = { ...e, data: e.data.map((ch) => ch.slice(dup)), deviceStartMs: e.deviceStartMs + (dup * 1000) / fs }; idx0 += dup;
    }
    const gap = idx0 - (this.lastDeviceIdx + 1);
    if (gap > 0 && this.lastDeviceIdx >= 0) {
      this.manifest.counts.samplesMissing += gap;
      this.mark('missing_samples', `${gap} samples (${(gap / fs).toFixed(3)} s) absent before device index ${idx0}`, 'device', gap / fs);
    }
    const m = e.data[0].length; const qScore = deviceQualityScore(this.latestQuality ? Object.fromEntries(Object.entries(this.latestQuality.byChannel).map(([k, v]) => [k, v.status])) : null);
    const movement = this.motionStats(2000); const moving = movement && (movement.magStd > 0.05 || movement.pitchRange > 5 || movement.rollRange > 5) ? 1 : 0;
    if (this.rawRowsInPart === 0) this.out.append(this.rawPath(), this.rawHeader());
    const lines: string[] = [];
    const recvMono = e.receivedMonoMs.toFixed(3), el = ((e.receivedMonoMs - this.startMono) / 1000).toFixed(4);
    for (let i = 0; i < m; i++) {
      const di = idx0 + i, slot = di % this.ringSize;
      const vals: string[] = [];
      for (let c = 0; c < this.names.length; c++) {
        const src = order[c]; const v = src >= 0 ? e.data[src]?.[i] : NaN;
        this.ring[c][slot] = Number.isFinite(v) ? v : NaN; vals.push(Number.isFinite(v) ? String(v) : '');
      }
      this.ringIdx[slot] = di;
      lines.push(`${this.sampleIndex++},${di},${this.packetIndex},${(e.deviceStartMs + (i * 1000) / fs).toFixed(3)},${e.receivedUtcMs},${recvMono},${el},${this.ctx.phase},${this.ctx.section},${this.state},${vals.join(',')},${qScore ?? ''},${moving}`);
    }
    this.out.append(this.rawPath(), lines.join('\n') + '\n');
    this.rawRowsInPart += m; this.packetIndex++;
    if (this.rawRowsInPart >= RAW_ROWS_PER_PART) { this.manifest.counts.rawParts++; this.rawRowsInPart = 0; }
    this.manifest.counts.samplesReceived += m; this.manifest.counts.packetsReceived++;
    this.lastDeviceIdx = idx0 + m - 1;
    this.runAnalysis();
    if (monoNow() - this.lastStatsMono > 500) {
      this.lastStatsMono = monoNow();
      this.events.emit('stats', { samples: this.manifest.counts.samplesReceived, missing: this.manifest.counts.samplesMissing, elapsed: this.elapsed(), state: this.state });
    }
  }

  private motionStats(ms: number) {
    if (!this.accel.length) return null;
    const t = this.accel[this.accel.length - 1].receivedUtcMs; const w = this.accel.filter((a) => a.receivedUtcMs >= t - ms);
    if (w.length < 2) return null;
    const mags = w.map((a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z));
    const range = (v: number[]) => Math.max(...v) - Math.min(...v);
    return { magStd: std(mags) || 0, pitchRange: range(w.map((a) => a.pitch)), rollRange: range(w.map((a) => a.roll)) };
  }
  private ctxAt(idx: number): RecorderContext {
    let c = this.phaseLog[0]?.ctx ?? this.ctx;
    for (const p of this.phaseLog) { if (p.fromIdx <= idx) c = p.ctx; else break; }
    return c;
  }

  private runAnalysis() {
    const win = Math.round(this.analysis.windowSec * this.fs), step = Math.round(this.analysis.stepSec * this.fs);
    while (this.lastDeviceIdx >= this.nextWindowStart + win - 1) {
      const s = this.nextWindowStart; this.nextWindowStart += step;
      const data = this.names.map(() => new Float64Array(win)); let present = 0;
      for (let k = 0; k < win; k++) {
        const slot = (s + k) % this.ringSize; const ok = this.ringIdx[slot] === s + k;
        if (ok) present++;
        for (let c = 0; c < this.names.length; c++) data[c][k] = ok ? this.ring[c][slot] : NaN;
      }
      // Gaps are linearly bridged ONLY for spectral estimation of this window; the window is
      // flagged (missing_samples) when completeness < 95 % and excluded from statistics.
      for (const ch of data) bridgeNaN(ch);
      const centre = this.ctxAt(s + win / 2), start = this.ctxAt(s), end = this.ctxAt(s + win - 1);
      const quality = this.latestQuality ? Object.fromEntries(Object.entries(this.latestQuality.byChannel).map(([k, v]) => [k, v.status])) : null;
      const wf = analyzeWindow({
        windowIndex: this.manifest.counts.windows, startSample: s, endSample: s + win - 1, elapsedStart: s / this.fs,
        utcStartMs: (this.firstDeviceMs ?? this.startUtc) + (s * 1000) / this.fs, channelNames: this.names, data, expectedSamples: win, presentSamples: present,
        phase: centre.phase, section: centre.section, eyes: centre.eyes, deviceQuality: quality, deviceQualityScore: deviceQualityScore(quality),
        acc: this.motionStats(this.analysis.windowSec * 1000), speech: start.speech || centre.speech || end.speech, focus: this.focus, calm: this.calm,
      }, this.analysis);
      if (start.phase !== end.phase) { wf.reasons.push('straddles_phase_boundary'); }
      this.applyLiveZ(wf);
      this.windows.push(wf); this.manifest.counts.windows++;
      this.out.append(`${this.dir}/features.jsonl`, JSON.stringify(wf) + '\n');
      for (const f of wf.flags) this.out.append(`${this.dir}/artifacts.jsonl`, JSON.stringify({ window: wf.windowIndex, start_sample: s, end_sample: s + win - 1, elapsed_start: s / this.fs, ...f }) + '\n');
      this.events.emit('window', wf);
    }
  }
  private rebuildBaselines() {
    const r = computeBaselines(this.windows, BAND_KEYS_FOR_Z(this.analysis));
    this.baselines = r; if (r.all) this.events.emit('baseline', r.all);
  }
  private applyLiveZ(wf: WindowFeatures) {
    const ref = referenceBaseline(this.baselines, wf.phase);
    if (!ref) return;
    wf.zBaseline = ref.label;
    for (const b of BAND_KEYS_FOR_Z(this.analysis)) wf.z[b] = wf.valid ? zScore(ref, b, b === 'gamma' ? (wf.gammaAbsQuiet ?? NaN) : wf.global.abs[b]) : null;
  }

  async saveManifest() {
    this.manifest.durationSec = this.elapsed(); this.manifest.expectedSamples = this.lastDeviceIdx + 1; this.manifest.updatedUtc = isoUtc(Date.now());
    await this.out.flush();
    await this.store.write(`${this.dir}/manifest.json`, JSON.stringify(this.manifest, null, 1));
  }

  async finish(notes = ''): Promise<SessionManifest> {
    if (this.stopped) return this.manifest;
    this.mark('session_end', notes ? 'with notes' : '', 'actual');
    this.stopped = true; this.unsubs.forEach((u) => u()); if (this.manifestTimer) clearInterval(this.manifestTimer);
    if (this.rawRowsInPart > 0) this.manifest.counts.rawParts++;
    this.manifest.status = 'complete'; this.manifest.endedUtc = isoUtc(Date.now()); this.manifest.notes = notes;
    await this.saveManifest(); await this.out.close();
    return this.manifest;
  }
}

function bridgeNaN(x: Float64Array) {
  let last = -1;
  for (let i = 0; i < x.length; i++) {
    if (Number.isFinite(x[i])) {
      if (last < i - 1) { const a = last >= 0 ? x[last] : x[i]; for (let j = last + 1; j < i; j++) x[j] = a + ((x[i] - a) * (j - last)) / (i - last); }
      last = i;
    }
  }
  if (last < 0) x.fill(0); else for (let j = last + 1; j < x.length; j++) x[j] = x[last];
}

/** Valid windows of each baseline phase -> baselines (eyes open, eyes closed, both). */
export function computeBaselines(windows: WindowFeatures[], bands: string[]) {
  const rows = (pred: (w: WindowFeatures) => boolean) => windows.filter((w) => w.valid && !w.reasons.includes('straddles_phase_boundary') && pred(w))
    .map((w) => ({ ...Object.fromEntries(bands.map((b) => [b, b === 'gamma' ? (w.gammaAbsQuiet ?? NaN) : w.global.abs[b as keyof typeof w.global.abs]])) }));
  const eoRows = rows((w) => w.phase === 'baseline_eo'), ecRows = rows((w) => w.phase === 'baseline_ec');
  return {
    eo: eoRows.length ? buildBaseline('eyes_open', 'Eyes-open baseline (this session)', eoRows, bands) : null,
    ec: ecRows.length ? buildBaseline('eyes_closed', 'Eyes-closed baseline (this session)', ecRows, bands) : null,
    all: eoRows.length + ecRows.length ? buildBaseline('within_session', 'Within-session baseline (eyes open + closed)', [...eoRows, ...ecRows], bands) : null,
  };
}
/**
 * Reference baseline rule (documented): eyes-open phases (reading) are compared with
 * the eyes-open baseline, eyes-closed phases (contemplation, recovery) with the
 * eyes-closed baseline; if that baseline is insufficient, the within-session one.
 */
export const EYES_OPEN_PHASES = ['reading', 'baseline_eo', 'preparation', 'banishing'];
export const EYES_CLOSED_PHASES = ['contemplation', 'section_contemplation', 'recovery', 'baseline_ec'];
export function referenceBaseline(b: { eo: Baseline | null; ec: Baseline | null; all: Baseline | null }, phase: string): Baseline | null {
  const pick = EYES_OPEN_PHASES.includes(phase) ? b.eo : EYES_CLOSED_PHASES.includes(phase) ? b.ec : null;
  if (pick?.sufficient) return pick;
  return b.all?.sufficient ? b.all : null;
}
