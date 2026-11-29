import type { WindowFeatures } from '../dsp/analyzer';
import { std, mean } from '../core/util';
import type { Settings } from '../app/state';

/**
 * Neurofeedback value in [0,1] for the selected variable, or null when feedback must
 * be suspended (invalid window, inadequate signal, or the phase does not allow it).
 * The value drives only a subtle visual (and optional soft tone). It never triggers
 * text, never "announces" anything, and is not a score.
 */
export const FEEDBACK_VARIABLES: { id: Settings['feedbackVariable']; label: string }[] = [
  { id: 'alpha_rel', label: 'Relative alpha (8–13 Hz)' }, { id: 'alpha_stability', label: 'Alpha stability (last 10 s)' },
  { id: 'alpha_z', label: 'Alpha z vs own baseline' }, { id: 'theta_z', label: 'Theta z vs own baseline' },
  { id: 'gamma_quiet_z', label: 'Artifact-controlled low gamma z' }, { id: 'none', label: 'No feedback' },
];
const FRIENDLY: Record<string, string> = {
  eye_movement: 'eye movement detected', jaw_or_facial: 'jaw or face muscle tension', head_movement: 'head movement', speech_interval: 'speaking',
  missing_samples: 'signal dropout', straddles_phase_boundary: 'step change',
};
export function feedbackValue(w: WindowFeatures | null, recent: WindowFeatures[], variable: Settings['feedbackVariable']): { value: number | null; reason: string } {
  if (!w || variable === 'none') return { value: null, reason: 'feedback off' };
  if (!w.valid) return { value: null, reason: w.reasons.map((r) => FRIENDLY[r] ?? r.replace(/_/g, ' ')).join(', ') || 'signal not clean' };
  if (w.deviceQualityScore !== null && w.deviceQualityScore < 0.5) return { value: null, reason: 'sensor contact is weak' };
  const z = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.max(0, Math.min(1, (v + 3) / 6)));
  switch (variable) {
    case 'alpha_rel': return { value: Math.max(0, Math.min(1, w.global.rel.alpha / 0.5)), reason: '' };
    case 'alpha_stability': { const v = recent.filter((x) => x.valid).slice(-5).map((x) => x.global.rel.alpha); if (v.length < 3) return { value: null, reason: 'collecting windows' }; return { value: Math.max(0, 1 - std(v) / Math.max(1e-6, mean(v))), reason: '' }; }
    case 'alpha_z': { const v = z(w.z.alpha); return v === null ? { value: null, reason: 'baseline not yet available' } : { value: v, reason: '' }; }
    case 'theta_z': { const v = z(w.z.theta); return v === null ? { value: null, reason: 'baseline not yet available' } : { value: v, reason: '' }; }
    case 'gamma_quiet_z': { const v = z(w.z.gamma); return v === null ? { value: null, reason: 'no artifact-controlled gamma for this window' } : { value: v, reason: '' }; }
  }
  return { value: null, reason: '' };
}
