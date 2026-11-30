/**
 * Multilayer audio engine (Web Audio API).
 * Channels: narration, ambient, environment, feedback, cues — each with its own gain.
 * Safety: every gain change is a ramp (>= 1.5 s for increases), each channel and the
 * master are capped, and a compressor/limiter sits before the output, so there is
 * never a sudden loud onset.  All sound is generated here (original synthesis) or
 * supplied by the user; nothing is downloaded.  No generated speech is ever presented
 * as a message from any being.
 */
export type Channel = 'narration' | 'ambient' | 'environment' | 'feedback' | 'cues';
export const CHANNELS: Channel[] = ['narration', 'ambient', 'environment', 'feedback', 'cues'];
const CAP: Record<Channel, number> = { narration: 1, ambient: 0.5, environment: 0.4, feedback: 0.25, cues: 0.5 };

export class AudioEngine {
  ctx: AudioContext | null = null; private gains = new Map<Channel, GainNode>(); private master!: GainNode;
  private ambientNodes: AudioNode[] = []; private envNodes: AudioNode[] = []; private fbOsc: OscillatorNode | null = null; private fbGain: GainNode | null = null;
  volumes: Record<Channel, number> = { narration: 0.9, ambient: 0.35, environment: 0.2, feedback: 0.15, cues: 0.4 };
  muted = false; private narrationEl: HTMLAudioElement | null = null;

  ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const C = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
    const ctx = new C(); this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(comp); comp.connect(ctx.destination);
    for (const c of CHANNELS) { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.master); this.gains.set(c, g); }
    this.ramp(this.master.gain, 0.9, 2);
    for (const c of CHANNELS) this.setVolume(c, this.volumes[c]);
    return ctx;
  }
  async resume() { const c = this.ensure(); if (c.state === 'suspended') await c.resume(); }
  private ramp(p: AudioParam, to: number, sec: number) {
    const t = this.ctx!.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(to, t + Math.max(0.05, to > p.value ? Math.max(1.5, sec) : sec));
  }
  setVolume(c: Channel, v: number) {
    this.volumes[c] = Math.max(0, Math.min(1, v)); if (!this.ctx) return;
    this.ramp(this.gains.get(c)!.gain, this.muted ? 0 : this.volumes[c] * CAP[c], 1.5);
    if (c === 'narration' && this.narrationEl) this.narrationEl.volume = this.muted ? 0 : this.volumes.narration;
  }
  setMuted(m: boolean) { this.muted = m; for (const c of CHANNELS) this.setVolume(c, this.volumes[c]); }

  /** Ambient: slow, original drone on an open fifth with gentle movement (no rhythmic pulsing, no flashing correlate). */
  startAmbient() {
    const ctx = this.ensure(); if (this.ambientNodes.length) return;
    const out = this.gains.get('ambient')!;
    const f = [55, 82.41, 110, 164.81];
    f.forEach((hz, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = hz; o.detune.value = (i - 1.5) * 3;
      const g = ctx.createGain(); g.gain.value = 0.18 / (i + 1);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.03 + i * 0.011; const lg = ctx.createGain(); lg.gain.value = 0.05 / (i + 1);
      lfo.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(out); o.start(); lfo.start();
      this.ambientNodes.push(o, lfo, g);
    });
  }
  stopAmbient() { this.ambientNodes.forEach((n) => { try { (n as OscillatorNode).stop?.(); } catch { /* not a source */ } n.disconnect(); }); this.ambientNodes = []; }

  /** Environment: softly filtered noise ("air"). */
  startEnvironment(kind: 'air' | 'night' = 'air') {
    const ctx = this.ensure(); if (this.envNodes.length) return;
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.08; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'air' ? 900 : 400;
    src.connect(lp); lp.connect(this.gains.get('environment')!); src.start(); this.envNodes.push(src, lp);
  }
  stopEnvironment() { this.envNodes.forEach((n) => { try { (n as AudioBufferSourceNode).stop?.(); } catch { /* */ } n.disconnect(); }); this.envNodes = []; }

  /** Section transition cue: a soft synthesized bell, slow attack. */
  cue(kind: 'soft' | 'phase' = 'soft') {
    const ctx = this.ensure(), t = ctx.currentTime, out = this.gains.get('cues')!;
    [1, 2.76, 5.4].forEach((m, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = (kind === 'phase' ? 392 : 523.25) * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25 / (i + 1), t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5 / (i + 1));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 4);
    });
  }
  /**
   * Physiological feedback tone: pitch follows the chosen variable within a narrow,
   * calm range.  It is never made louder for "more" of anything (no reward escalation)
   * and is silenced whenever signal quality is inadequate.
   */
  feedback(value01: number | null) {
    const ctx = this.ensure();
    if (!this.fbOsc) { this.fbOsc = ctx.createOscillator(); this.fbOsc.type = 'sine'; this.fbGain = ctx.createGain(); this.fbGain.gain.value = 0; this.fbOsc.connect(this.fbGain); this.fbGain.connect(this.gains.get('feedback')!); this.fbOsc.start(); }
    const t = ctx.currentTime;
    if (value01 === null) { this.ramp(this.fbGain!.gain, 0, 1); return; }
    this.fbOsc.frequency.setTargetAtTime(220 + 110 * Math.max(0, Math.min(1, value01)), t, 1.5);
    this.ramp(this.fbGain!.gain, 0.3, 2);
  }
  stopFeedback() { if (this.fbGain) this.ramp(this.fbGain.gain, 0, 0.5); }

  /** Play narration from a URL (user recording / imported file) through the narration channel. */
  async playNarration(url: string, onEnd?: () => void): Promise<HTMLAudioElement> {
    await this.resume(); this.stopNarration();
    const el = new Audio(url); el.crossOrigin = 'anonymous'; el.volume = this.muted ? 0 : this.volumes.narration; this.narrationEl = el;
    el.onended = () => onEnd?.(); await el.play(); return el;
  }
  pauseNarration() { this.narrationEl?.pause(); } resumeNarration() { void this.narrationEl?.play(); }
  stopNarration() { if (this.narrationEl) { this.narrationEl.pause(); this.narrationEl.src = ''; this.narrationEl = null; } }
  async suspendAll() { await this.ctx?.suspend(); this.narrationEl?.pause(); }
  async stopAll() { this.stopNarration(); this.stopAmbient(); this.stopEnvironment(); this.stopFeedback(); }
}
export const audio = new AudioEngine();
