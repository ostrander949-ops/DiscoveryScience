import { Emitter } from '../core/emitter';
import { monoNow } from '../core/util';
import type { EegProvider, StreamKind, ConnectionState, SignalQualitySample, DeviceStatusSample } from '../eeg/types';
import { SimulatedProvider } from '../eeg/simulated';
import { NeurosityProvider } from '../eeg/neurosity';
import { fileStore, sessionForeground, getLocation, LsNative, isNative } from '../native/bridge';
import { SessionRecorder } from '../session/recorder';
import { Protocol } from '../session/protocols';
import { TEXT } from '../content/text';
import { audio } from '../audio/engine';
import { headingService } from '../compass/heading';
import type { WindowFeatures } from '../dsp/analyzer';
import { PracticeRunner } from '../practice/runner';
import { buildRite, RitePace } from '../practice/rite';
import { VoiceboxNarrator } from '../audio/voicebox';

export interface Settings {
  reducedMotion: boolean; lineHz: 50 | 60; stream: StreamKind; feedbackMode: 'immersive' | 'fiveband' | 'research';
  feedbackVariable: 'alpha_rel' | 'alpha_stability' | 'theta_z' | 'alpha_z' | 'gamma_quiet_z' | 'none'; feedbackTone: boolean;
  showLabels: boolean; colourCorrespondences: boolean; edition: string; narration: 'none' | 'recorded' | 'tts' | 'voicebox'; ttsRate: number;
  voiceboxUrl: string; voiceboxVoice: string; voiceboxReadPassages: boolean;
  manualLocation: { lat: number; lon: number } | null; useLocation: boolean; includeJournalInExport: boolean; encryptExports: boolean; zThreshold: number;
  xlsxRawRows: number; onboarded: boolean;
}
const DEFAULTS: Settings = {
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, lineHz: 60, stream: 'raw', feedbackMode: 'immersive', feedbackVariable: 'alpha_rel', feedbackTone: false,
  showLabels: true, colourCorrespondences: true, edition: 'otohu', narration: 'voicebox', ttsRate: 0.85, voiceboxUrl: '', voiceboxVoice: 'Monty', voiceboxReadPassages: true, manualLocation: null, useLocation: false, includeJournalInExport: false,
  encryptExports: false, zThreshold: 2, xlsxRawRows: 200000, onboarded: false,
};
const KEY = 'liber-samekh-settings-v1';
function loadSettings(): Settings { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEFAULTS }; } }

export interface AppEvents extends Record<string, unknown> {
  settings: Settings; connection: { state: ConnectionState; provider: string | null }; quality: SignalQualitySample; status: DeviceStatusSample;
  window: WindowFeatures; runner: RunnerState | null; location: { lat: number; lon: number; source: string } | null; toast: string;
}
export interface RunnerState { protocol: Protocol; phaseIndex: number; phaseElapsed: number; phaseRemaining: number | null; totalElapsed: number; paused: boolean; finished: boolean; sessionId: string; section: string; }

class App {
  readonly events = new Emitter<AppEvents>();
  settings = loadSettings(); store = fileStore; provider: EegProvider | null = null; neurosity = new NeurosityProvider();
  quality: SignalQualitySample | null = null; status: DeviceStatusSample | null = null; connection: ConnectionState = 'disconnected';
  location: { lat: number; lon: number; source: string } | null = null; recorder: SessionRecorder | null = null; runner: SessionRunner | null = null; practice: PracticeRunner | null = null;
  lastWindow: WindowFeatures | null = null; private unsubs: (() => void)[] = [];
  readonly voicebox = new VoiceboxNarrator(fileStore, () => this.settings.voiceboxUrl, () => this.settings.voiceboxVoice);

  saveSettings(p: Partial<Settings>) { this.settings = { ...this.settings, ...p }; try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* storage full */ } document.documentElement.classList.toggle('reduced-motion', this.settings.reducedMotion); this.events.emit('settings', this.settings); }
  toast(m: string) { this.events.emit('toast', m); }

  async refreshLocation(): Promise<void> {
    if (this.settings.manualLocation) this.location = { ...this.settings.manualLocation, source: 'entered manually' };
    else if (this.settings.useLocation) { try { const l = await getLocation(); this.location = { lat: l.lat, lon: l.lon, source: l.source }; } catch (e) { this.toast(`Location unavailable: ${String((e as Error).message ?? e)}`); } }
    if (this.location) await headingService.setLocation(this.location.lat, this.location.lon).catch(() => undefined);
    this.events.emit('location', this.location);
  }

  attach(p: EegProvider) {
    this.unsubs.forEach((u) => u()); this.unsubs = []; this.provider = p;
    this.unsubs.push(p.events.on('quality', (q) => { this.quality = q; this.events.emit('quality', q); }), p.events.on('status', (s) => { this.status = s; this.events.emit('status', s); }),
      p.events.on('connection', (c) => { this.connection = c.state; this.events.emit('connection', { state: c.state, provider: p.id }); }),
      p.events.on('log', (l) => { if (l.level !== 'info') this.toast(l.message); }));
  }
  async useSimulated() { await this.provider?.stop(); const s = new SimulatedProvider({ seed: Date.now() & 0xffff }); this.attach(s); await s.start(this.settings.stream); }
  async useNeurosity(deviceId: string) { await this.provider?.stop(); await this.neurosity.selectDevice(deviceId); this.attach(this.neurosity); await this.neurosity.start(this.settings.stream); }
  async disconnect() { if (this.recorder) throw new Error('Stop the recording first.'); await this.provider?.stop(); this.provider = null; this.connection = 'disconnected'; this.events.emit('connection', { state: 'disconnected', provider: null }); }

  async startRecording(protocol: Protocol): Promise<SessionRunner> {
    if (!this.provider || !this.provider.device()) throw new Error('Connect a headset (or the simulator) first.');
    if (this.recorder) throw new Error('A session is already recording.');
    const rec = new SessionRecorder(this.store, this.provider);
    await rec.begin({ protocolId: protocol.id, protocolTitle: protocol.title, condition: protocol.condition, textVersion: TEXT.text_version, stream: this.settings.stream, lineHz: this.settings.lineHz, location: this.location });
    rec.events.on('window', (w) => { this.lastWindow = w; this.events.emit('window', w); });
    this.recorder = rec; await sessionForeground(true).catch(() => undefined);
    if (isNative()) await LsNative.keepScreenOn({ on: true }).catch(() => undefined);
    this.runner = new SessionRunner(this, protocol, rec); this.runner.start(); return this.runner;
  }
  /** Start the guided rite. Records EEG when a headset (or the simulator) is connected; otherwise practice only. */
  async startPractice(pace: RitePace): Promise<PracticeRunner> {
    if (this.practice || this.recorder) throw new Error('A session is already running.');
    const steps = buildRite(pace); let rec: SessionRecorder | null = null;
    if (this.provider?.device()) {
      rec = new SessionRecorder(this.store, this.provider);
      await rec.begin({ protocolId: `rite-${pace}`, protocolTitle: pace === 'full' ? 'The Guided Rite · full' : 'The Guided Rite · short', condition: 'liber_samekh', textVersion: TEXT.text_version, stream: this.settings.stream, lineHz: this.settings.lineHz, location: this.location });
      rec.events.on('window', (w) => { this.lastWindow = w; this.events.emit('window', w); });
      this.recorder = rec; await sessionForeground(true, 'The Guided Rite', 'Recording EEG. Tap to return.').catch(() => undefined);
    }
    if (isNative()) await LsNative.keepScreenOn({ on: true }).catch(() => undefined);
    this.practice = new PracticeRunner(steps, rec, pace); this.practice.begin(); return this.practice;
  }
  async endPractice(notes = ''): Promise<string | null> {
    const p = this.practice; if (!p) return null; p.stop(); this.practice = null;
    if (isNative()) await LsNative.keepScreenOn({ on: false }).catch(() => undefined);
    return this.recorder ? this.endRecording(notes) : null;
  }
  async endRecording(notes = ''): Promise<string | null> {
    const rec = this.recorder; if (!rec) return null;
    this.runner?.stopTimers(); this.practice?.stop(); const m = await rec.finish(notes);
    this.recorder = null; this.runner = null; this.events.emit('runner', null);
    await sessionForeground(false).catch(() => undefined); if (isNative()) await LsNative.keepScreenOn({ on: false }).catch(() => undefined);
    audio.stopFeedback(); return m.sessionId;
  }
}

/** Drives the timed phases of a protocol and records what ACTUALLY happened. */
export class SessionRunner {
  phaseIndex = -1; private phaseStart = 0; private sessionStart = 0; private pausedAt: number | null = null; private pausedTotal = 0; private timer: ReturnType<typeof setInterval> | null = null;
  section = ''; finished = false;
  constructor(private app: App, readonly protocol: Protocol, readonly rec: SessionRecorder) {}
  start() { this.sessionStart = monoNow(); this.next(); this.timer = setInterval(() => this.tick(), 250); }
  stopTimers() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  get phase() { return this.protocol.phases[this.phaseIndex]; }
  private phaseElapsed() { return (((this.pausedAt ?? monoNow()) - this.phaseStart) - this.pausedTotal) / 1000; }
  state(): RunnerState {
    const p = this.phase, el = this.phaseElapsed();
    return { protocol: this.protocol, phaseIndex: this.phaseIndex, phaseElapsed: el, phaseRemaining: p?.seconds ? Math.max(0, p.seconds - el) : null,
      totalElapsed: (monoNow() - this.sessionStart) / 1000, paused: this.pausedAt !== null, finished: this.finished, sessionId: this.rec.id, section: this.section };
  }
  private tick() {
    const p = this.phase; if (!p || this.pausedAt !== null) { this.app.events.emit('runner', this.state()); return; }
    if (p.seconds !== null && this.phaseElapsed() >= p.seconds) this.next(); else this.app.events.emit('runner', this.state());
  }
  next(skipped = false) {
    if (skipped && this.phase) this.rec.mark('phase_skipped', this.phase.kind, 'user');
    this.phaseIndex++; this.phaseStart = monoNow(); this.pausedTotal = 0; this.pausedAt = null;
    const p = this.phase;
    if (!p) { this.finished = true; this.rec.setContext({ phase: 'complete', speech: false }); audio.cue('phase'); this.app.events.emit('runner', this.state()); return; }
    if (p.kind === 'reading' && !this.section) this.section = 'I.A';
    this.rec.setContext({ phase: p.kind, eyes: p.eyes, speech: false, section: p.kind === 'reading' ? this.section : this.section }, p.label);
    if (this.phaseIndex > 0) audio.cue('phase');
    this.app.events.emit('runner', this.state());
  }
  setSection(id: string) { this.section = id; this.rec.setContext({ section: id }); }
  setSpeech(on: boolean) { this.rec.setContext({ speech: on }, on ? 'user reading aloud' : ''); }
  pause() { if (this.pausedAt !== null) return; this.pausedAt = monoNow(); this.rec.mark('paused', this.phase?.kind ?? '', 'user'); this.app.events.emit('runner', this.state()); }
  resume() { if (this.pausedAt === null) return; this.pausedTotal += monoNow() - this.pausedAt; this.pausedAt = null; this.rec.mark('resumed', this.phase?.kind ?? '', 'user'); this.app.events.emit('runner', this.state()); }
  observation(text: string) { this.rec.mark('user_observation', text, 'user'); }
  movement(text = 'user-reported movement') { this.rec.mark('movement', text, 'user'); }
}

export const app = new App();
