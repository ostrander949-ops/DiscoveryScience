import { mean } from '../core/util';
import type { WindowFeatures } from '../dsp/analyzer';
import type { LoadedSession } from '../session/analysis';

/**
 * Per-step EEG summary of a guided rite. Step boundaries are the ACTUAL `rite_step`
 * events, placed on the EEG timeline by the device sample index at which they happened.
 * Windows are assigned to the step containing their centre. Statistics use valid
 * windows only; z-scores are the post-hoc values (run analyzeSession first).
 */
export interface StepSummary {
  id: string; title: string; phase: string; section: string; startSec: number; endSec: number; seconds: number;
  windows: number; validWindows: number; artifactShare: number;
  alphaZ: number | null; thetaZ: number | null; betaZ: number | null; gammaZ: number | null; alphaRel: number | null;
  spoken: boolean; visits: number;
}
export interface Journey { steps: StepSummary[]; highlights: string[]; }

export function journeyOf(s: LoadedSession): Journey {
  const fs = s.manifest.samplingRate;
  const marks = s.events.filter((e) => e.trial_type === 'rite_step').map((e) => ({ t: (e.device_sample_index ?? 0) / fs, value: e.value, phase: e.phase, section: e.section }));
  const endT = (s.manifest.expectedSamples || s.manifest.counts.samplesReceived) / fs;
  const speech = s.events.filter((e) => e.trial_type === 'speech_start').map((e) => (e.device_sample_index ?? 0) / fs);
  const byId = new Map<string, StepSummary>(); const order: string[] = [];
  const wins = new Map<string, WindowFeatures[]>();
  marks.forEach((m, i) => {
    const [id, ...rest] = m.value.split(' · '); const title = rest.join(' · ') || id;
    const end = marks[i + 1]?.t ?? endT;
    let st = byId.get(id);
    if (!st) { st = { id, title, phase: m.phase, section: m.section, startSec: m.t, endSec: end, seconds: 0, windows: 0, validWindows: 0, artifactShare: 0, alphaZ: null, thetaZ: null, betaZ: null, gammaZ: null, alphaRel: null, spoken: false, visits: 0 }; byId.set(id, st); order.push(id); wins.set(id, []); }
    st.visits++; st.seconds += Math.max(0, end - m.t); st.endSec = end;
    if (speech.some((t) => t >= m.t && t < end)) st.spoken = true;
    wins.get(id)!.push(...s.windows.filter((w) => w.elapsedCenter >= m.t && w.elapsedCenter < end));
  });
  const avg = (v: (number | null | undefined)[]) => { const f = v.filter((x): x is number => x !== null && x !== undefined && Number.isFinite(x)); return f.length ? mean(f) : null; };
  const steps = order.map((id) => {
    const st = byId.get(id)!, w = wins.get(id)!, v = w.filter((x) => x.valid);
    return { ...st, windows: w.length, validWindows: v.length, artifactShare: w.length ? 1 - v.length / w.length : 0,
      alphaZ: avg(v.map((x) => x.z.alpha)), thetaZ: avg(v.map((x) => x.z.theta)), betaZ: avg(v.map((x) => x.z.beta)), gammaZ: avg(v.map((x) => x.z.gamma)), alphaRel: avg(v.map((x) => x.global.rel.alpha)) };
  });
  const highlights: string[] = [];
  const contemplative = steps.filter((x) => x.phase === 'section_contemplation' || x.phase === 'contemplation');
  const top = (key: 'alphaZ' | 'thetaZ' | 'gammaZ', label: string) => {
    const c = contemplative.filter((x) => x[key] !== null && x.validWindows >= 3).sort((a, b) => (b[key] as number) - (a[key] as number))[0];
    if (c) highlights.push(`${label} relative to your eyes-closed baseline was highest during “${c.title}” (mean z ${(c[key] as number).toFixed(2)}, ${c.validWindows} clean windows).`);
  };
  top('alphaZ', 'Alpha'); top('thetaZ', 'Theta'); top('gammaZ', 'Artifact-controlled low gamma');
  const noisy = steps.filter((x) => x.windows >= 3 && x.artifactShare > 0.5).map((x) => x.title);
  if (noisy.length) highlights.push(`More than half the windows were set aside as artifacts during: ${noisy.slice(0, 4).join(', ')}${noisy.length > 4 ? '…' : ''}. Reading aloud and movement do this; it is expected.`);
  if (!contemplative.some((x) => x.alphaZ !== null)) highlights.push('No baseline-relative values could be computed (the stillness steps did not yield enough clean windows, or no headset was connected).');
  return { steps, highlights };
}
