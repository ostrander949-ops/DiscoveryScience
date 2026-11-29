import type { SpectralFeatures } from './bands';
import { std } from '../core/util';

/**
 * Artifact annotation.  Two confidence levels are kept strictly apart:
 *  - "detected": a measured, unambiguous condition (flat line, rail saturation,
 *    missing samples, device-reported no contact, accelerometer-measured motion,
 *    an interval the protocol itself marks as spoken).
 *  - "suspected": a heuristic signature (EOG, EMG, jaw, line interference,
 *    electrode instability).  Consumer dry-electrode EEG cannot separate scalp
 *    muscle activity from cortical gamma with certainty; these flags say "this
 *    looks like", never "this is".
 * Source samples are never modified or deleted; flags only exclude windows or
 * channels from derived statistics.
 */
export type ArtifactCode =
  | 'flatline' | 'saturation' | 'missing_samples' | 'no_contact' | 'head_movement' | 'speech_interval'
  | 'eye_movement' | 'muscle_emg' | 'jaw_or_facial' | 'electrode_instability' | 'line_interference' | 'poor_signal';
export type ArtifactLevel = 'detected' | 'suspected';

export interface ArtifactFlag { code: ArtifactCode; level: ArtifactLevel; channel: string | null; value: number | null; rule: string; }

export interface ArtifactThresholds {
  flatlineStdUv: number; saturationAbsUv: number; instabilityPtpUv: number;
  eogPtpUv: number; eogCorr: number; emgSlope: number; emgGammaRel: number;
  jawMinChannels: number; motionAccStdG: number; motionAngleDeg: number;
  lineRatio: number; minCompleteness: number; hfBurstRatio: number;
}
export const DEFAULT_THRESHOLDS: ArtifactThresholds = {
  flatlineStdUv: 0.1,      // < 0.1 uV SD over 4 s: no physiological signal
  saturationAbsUv: 2000,   // |x| beyond plausible scalp EEG for a dry-electrode amplifier
  instabilityPtpUv: 250,   // peak-to-peak > 250 uV in a 4-s window
  eogPtpUv: 120,           // frontal (F5/F6) 1-4 Hz excursion
  eogCorr: 0.8,            // F5/F6 low-frequency correlation (common ocular source)
  emgSlope: -0.5,          // log-log PSD slope 20-45 Hz flatter than this = broadband muscle signature
  emgGammaRel: 0.25,       // and relative 30-45 Hz power above 25 %
  jawMinChannels: 4,       // EMG signature on >= 4 channels at once
  motionAccStdG: 0.05,     // accelerometer magnitude SD (g) within the window
  motionAngleDeg: 5,       // pitch or roll change within the window
  lineRatio: 8,            // line-frequency bin power / neighbouring bins (rawUnfiltered only)
  minCompleteness: 0.95,   // fraction of expected samples present
  hfBurstRatio: 3,         // a 0.5-s block with >25 Hz RMS 3x the lower-quartile block = transient muscle burst
};

export interface ChannelWindowInput {
  name: string; x: Float64Array; xLow?: Float64Array; spec: SpectralFeatures; deviceQuality?: string;
  linePeakRatio?: number;
  /** max / median RMS of >25 Hz activity over 0.5-s blocks (transient muscle bursts). */
  hfBurstRatio?: number;
}
export interface WindowContext {
  completeness: number;
  acc?: { magStd: number; pitchRange: number; rollRange: number } | null;
  speech: boolean;
  thresholds?: ArtifactThresholds;
}

function corr(a: Float64Array, b: Float64Array): number {
  const n = Math.min(a.length, b.length); if (n < 3) return NaN;
  let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const da = a[i] - ma, db = b[i] - mb; sab += da * db; saa += da * da; sbb += db * db; }
  return sab / Math.sqrt(saa * sbb);
}

export function annotateWindow(chs: ChannelWindowInput[], ctx: WindowContext): ArtifactFlag[] {
  const t = ctx.thresholds ?? DEFAULT_THRESHOLDS;
  const flags: ArtifactFlag[] = [];
  if (ctx.completeness < t.minCompleteness)
    flags.push({ code: 'missing_samples', level: 'detected', channel: null, value: ctx.completeness, rule: `completeness < ${t.minCompleteness}` });
  if (ctx.acc && (ctx.acc.magStd > t.motionAccStdG || ctx.acc.pitchRange > t.motionAngleDeg || ctx.acc.rollRange > t.motionAngleDeg))
    flags.push({ code: 'head_movement', level: 'detected', channel: null, value: Math.max(ctx.acc.pitchRange, ctx.acc.rollRange),
      rule: `accelerometer SD > ${t.motionAccStdG} g or pitch/roll change > ${t.motionAngleDeg} deg` });
  if (ctx.speech) flags.push({ code: 'speech_interval', level: 'detected', channel: null, value: null, rule: 'protocol marks this interval as spoken' });

  let emgChannels = 0;
  for (const c of chs) {
    const sd = std(c.x);
    let mx = -Infinity, mn = Infinity; for (let i = 0; i < c.x.length; i++) { if (c.x[i] > mx) mx = c.x[i]; if (c.x[i] < mn) mn = c.x[i]; }
    const ptp = mx - mn;
    if (!(sd >= t.flatlineStdUv)) flags.push({ code: 'flatline', level: 'detected', channel: c.name, value: sd, rule: `SD < ${t.flatlineStdUv} uV` });
    if (Math.max(Math.abs(mx), Math.abs(mn)) >= t.saturationAbsUv) flags.push({ code: 'saturation', level: 'detected', channel: c.name, value: Math.max(Math.abs(mx), Math.abs(mn)), rule: `|x| >= ${t.saturationAbsUv} uV` });
    if (c.deviceQuality === 'noContact') flags.push({ code: 'no_contact', level: 'detected', channel: c.name, value: null, rule: 'device signal quality = noContact' });
    else if (c.deviceQuality === 'bad') flags.push({ code: 'poor_signal', level: 'suspected', channel: c.name, value: null, rule: 'device signal quality = bad' });
    if (ptp > t.instabilityPtpUv) flags.push({ code: 'electrode_instability', level: 'suspected', channel: c.name, value: ptp, rule: `peak-to-peak > ${t.instabilityPtpUv} uV` });
    const emg = c.spec.slope20to45 > t.emgSlope && c.spec.rel.gamma > t.emgGammaRel;
    const burst = c.hfBurstRatio !== undefined && c.hfBurstRatio > t.hfBurstRatio;
    if (emg) flags.push({ code: 'muscle_emg', level: 'suspected', channel: c.name, value: c.spec.slope20to45, rule: `20-45 Hz log-log slope > ${t.emgSlope} and gamma rel > ${t.emgGammaRel}` });
    else if (burst) flags.push({ code: 'muscle_emg', level: 'suspected', channel: c.name, value: c.hfBurstRatio!, rule: `transient >25 Hz burst: 0.5-s block RMS > ${t.hfBurstRatio}x lower-quartile block RMS` });
    if (emg || burst) emgChannels++;
    if (c.linePeakRatio !== undefined && c.linePeakRatio > t.lineRatio)
      flags.push({ code: 'line_interference', level: 'suspected', channel: c.name, value: c.linePeakRatio, rule: `line bin / neighbours > ${t.lineRatio}` });
  }
  if (emgChannels >= t.jawMinChannels)
    flags.push({ code: 'jaw_or_facial', level: 'suspected', channel: null, value: emgChannels, rule: `EMG signature on >= ${t.jawMinChannels} channels simultaneously` });

  const f5 = chs.find((c) => c.name.toUpperCase() === 'F5'), f6 = chs.find((c) => c.name.toUpperCase() === 'F6');
  if (f5?.xLow && f6?.xLow) {
    const ptp = (v: Float64Array) => { let a = -Infinity, b = Infinity; for (const x of v) { if (x > a) a = x; if (x < b) b = x; } return a - b; };
    const r = corr(f5.xLow, f6.xLow);
    if ((ptp(f5.xLow) > t.eogPtpUv || ptp(f6.xLow) > t.eogPtpUv) && r > t.eogCorr)
      flags.push({ code: 'eye_movement', level: 'suspected', channel: 'F5,F6', value: r, rule: `frontal 1-4 Hz excursion > ${t.eogPtpUv} uV with F5/F6 r > ${t.eogCorr}` });
  }
  return flags;
}

/** Codes that exclude a single channel from the window's statistics. */
export const CHANNEL_EXCLUDING: ArtifactCode[] = ['flatline', 'saturation', 'no_contact', 'electrode_instability', 'poor_signal'];
/** Codes that invalidate the whole window for the "quiet-state" statistics. */
export const WINDOW_EXCLUDING: ArtifactCode[] = ['missing_samples', 'head_movement', 'speech_interval', 'jaw_or_facial', 'eye_movement'];
/** Codes that exclude a channel from GAMMA statistics specifically (EMG contaminates gamma most). */
export const GAMMA_EXCLUDING: ArtifactCode[] = ['muscle_emg', 'line_interference'];

export interface WindowValidity {
  valid: boolean; validChannels: string[]; gammaValidChannels: string[]; reasons: string[];
}
export function windowValidity(names: string[], flags: ArtifactFlag[], minChannels = 6): WindowValidity {
  const reasons: string[] = [];
  const bad = new Set<string>(), gammaBad = new Set<string>();
  for (const f of flags) {
    if (f.channel && CHANNEL_EXCLUDING.includes(f.code)) f.channel.split(',').forEach((c) => bad.add(c));
    if (f.channel && GAMMA_EXCLUDING.includes(f.code)) f.channel.split(',').forEach((c) => gammaBad.add(c));
    if (WINDOW_EXCLUDING.includes(f.code)) reasons.push(f.code);
  }
  const validChannels = names.filter((n) => !bad.has(n));
  const gammaValidChannels = validChannels.filter((n) => !gammaBad.has(n));
  if (validChannels.length < minChannels) reasons.push(`only ${validChannels.length} usable channels`);
  return { valid: reasons.length === 0, validChannels, gammaValidChannels, reasons: [...new Set(reasons)] };
}
