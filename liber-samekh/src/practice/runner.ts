import { Emitter } from '../core/emitter';
import { monoNow } from '../core/util';
import type { SessionRecorder } from '../session/recorder';
import type { RiteStep } from './rite';

export interface PracticeState {
  index: number; step: RiteStep; total: number; stepElapsed: number; stepRemaining: number | null;
  totalElapsed: number; paused: boolean; finished: boolean; speaking: boolean; sessionId: string | null;
}

/**
 * Drives the guided rite step by step. Timed steps advance on their own with a soft
 * bell; reading steps wait for the practitioner. Every transition, pause, back-step and
 * spoken interval is written to the recording as an ACTUAL event, so the EEG of each
 * window is attributed to the step that was really on screen.
 * Works with or without a headset (rec = null => practice without recording).
 */
export class PracticeRunner {
  readonly events = new Emitter<{ state: PracticeState; step: { from: RiteStep | null; to: RiteStep } }>();
  index = -1; private stepStart = 0; private start = 0; private pausedAt: number | null = null; private pausedTotal = 0;
  private timer: ReturnType<typeof setInterval> | null = null; finished = false; speaking = false;
  constructor(readonly steps: RiteStep[], readonly rec: SessionRecorder | null, readonly pace: string) {}

  begin() { this.start = monoNow(); this.goto(0); this.timer = setInterval(() => this.tick(), 250); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  get step() { return this.steps[Math.max(0, this.index)]; }
  private elapsed() { return ((this.pausedAt ?? monoNow()) - this.stepStart - this.pausedTotal) / 1000; }
  state(): PracticeState {
    const s = this.step, el = this.elapsed();
    return { index: this.index, step: s, total: this.steps.length, stepElapsed: el, stepRemaining: s.seconds ? Math.max(0, s.seconds - el) : null,
      totalElapsed: (monoNow() - this.start) / 1000, paused: this.pausedAt !== null, finished: this.finished, speaking: this.speaking, sessionId: this.rec?.id ?? null };
  }
  private tick() {
    if (this.finished) return;
    const s = this.step;
    if (this.pausedAt === null && s.seconds !== null && this.elapsed() >= s.seconds) this.next();
    else this.events.emit('state', this.state());
  }
  goto(i: number, how: 'auto' | 'user' | 'back' = 'auto') {
    const from = this.index >= 0 ? this.step : null;
    if (i < 0 || i >= this.steps.length) return;
    if (this.speaking) this.setSpeaking(false);
    if (how === 'back') this.rec?.mark('step_back', `${from?.id} -> ${this.steps[i].id}`, 'user');
    this.index = i; this.stepStart = monoNow(); this.pausedAt = null; this.pausedTotal = 0;
    const to = this.step;
    this.rec?.setContext({ phase: to.phase, section: to.section, eyes: to.eyes, speech: false }, to.title);
    this.rec?.mark('rite_step', `${to.id} · ${to.title}`, how === 'auto' ? 'actual' : 'user');
    if (to.kind === 'close') { this.finished = true; this.stop(); }
    this.events.emit('step', { from, to });
    this.events.emit('state', this.state());
  }
  next() { if (this.index < this.steps.length - 1) this.goto(this.index + 1, 'auto'); }
  continue() { if (this.index < this.steps.length - 1) this.goto(this.index + 1, 'user'); }
  back() { if (this.index > 0) this.goto(this.index - 1, 'back'); }
  pause() { if (this.pausedAt !== null) return; this.pausedAt = monoNow(); this.rec?.mark('paused', this.step.id, 'user'); this.events.emit('state', this.state()); }
  resume() { if (this.pausedAt === null) return; this.pausedTotal += monoNow() - this.pausedAt; this.pausedAt = null; this.rec?.mark('resumed', this.step.id, 'user'); this.events.emit('state', this.state()); }
  setSpeaking(on: boolean) { this.speaking = on; this.rec?.setContext({ speech: on }, on ? 'reading aloud' : ''); this.events.emit('state', this.state()); }
  observation(t: string) { this.rec?.mark('user_observation', t, 'user'); }
}
