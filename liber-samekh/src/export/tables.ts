import { fmt, isoUtc } from '../core/util';
import type { WindowFeatures } from '../dsp/analyzer';
import { FIVE_BANDS } from '../dsp/bands';
import type { LoadedSession, SessionSummary } from '../session/analysis';

/** Missing-value convention for every export: an EMPTY cell means "not available". Values are never zero-filled or imputed. */
export type Cell = string | number | null | undefined | boolean;
export interface Table { name: string; columns: string[]; rows: Cell[][]; note?: string; }

export const csvCell = (v: Cell): string => {
  if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return '';
  const s = typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? '1' : '0') : v;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const tsvCell = (v: Cell): string => {
  if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return 'n/a'; // BIDS convention for TSV
  return String(typeof v === 'boolean' ? (v ? 1 : 0) : v).replace(/[\t\n\r]/g, ' ');
};
export const toCsv = (t: Table) => [t.columns.join(','), ...t.rows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n';
export const toTsv = (t: Table) => [t.columns.join('\t'), ...t.rows.map((r) => r.map(tsvCell).join('\t'))].join('\n') + '\n';
const num = (x: number | null | undefined, d = 6): number | null => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toPrecision(d + 1)));

/** Quick CSV: ONE ROW PER PROCESSED 4-s ANALYSIS WINDOW (row_type = processed_window). */
export function featureTable(s: LoadedSession): Table {
  const names = s.manifest.channelNames, hg = s.manifest.analysis.highGamma;
  const columns = ['row_type', 'session_id', 'window_index', 'timestamp_utc', 'elapsed_seconds', 'window_start_s', 'window_end_s', 'phase', 'historical_section', 'eyes',
    ...FIVE_BANDS.map((b) => `${b}_absolute`), ...FIVE_BANDS.map((b) => `${b}_relative`),
    'alpha_z', 'theta_z', 'beta_z', 'gamma_z', 'delta_z', 'z_baseline',
    'gamma_absolute_quiet', ...(hg ? ['high_gamma_absolute', 'high_gamma_z'] : []),
    'theta_alpha_ratio', 'theta_beta_ratio', 'alpha_beta_ratio', 'individual_alpha_peak_hz', 'spectral_entropy', 'total_power_1_45',
    'focus', 'calm', 'signal_quality', 'completeness', 'artifact_flag', 'artifact_codes', 'valid_window', 'invalid_reasons', 'valid_channels', 'simulated',
    ...names.flatMap((n) => [...FIVE_BANDS.map((b) => `${n}_${b}_abs`), ...FIVE_BANDS.map((b) => `${n}_${b}_rel`), `${n}_iaf_hz`, `${n}_valid`, `${n}_gamma_valid`, `${n}_device_quality`])];
  const rows = s.windows.map((w: WindowFeatures) => [
    'processed_window', s.manifest.sessionId, w.windowIndex, isoUtc(w.utcCenterMs), num(w.elapsedCenter, 6), num(w.elapsedStart, 6), num(w.elapsedStart + s.manifest.analysis.windowSec, 6), w.phase, w.section, w.eyes,
    ...FIVE_BANDS.map((b) => num(w.global.abs[b])), ...FIVE_BANDS.map((b) => num(w.global.rel[b])),
    num(w.z.alpha), num(w.z.theta), num(w.z.beta), num(w.z.gamma), num(w.z.delta), w.zBaseline ?? '',
    num(w.gammaAbsQuiet), ...(hg ? [num(w.global.abs.highGamma), num(w.z.highGamma)] : []),
    num(w.global.thetaAlpha), num(w.global.thetaBeta), num(w.global.alphaBeta), num(w.global.iaf), num(w.global.entropy), num(w.global.total),
    num(w.focus), num(w.calm), num(w.deviceQualityScore), num(w.completeness), w.flags.length > 0 ? 1 : 0, [...new Set(w.flags.map((f) => `${f.code}:${f.level}`))].join('|'),
    w.valid ? 1 : 0, w.reasons.join('|'), w.channels.filter((c) => c.valid).map((c) => c.name).join('|'), s.manifest.simulated ? 1 : 0,
    ...w.channels.flatMap((c) => [...FIVE_BANDS.map((b) => num(c.abs[b])), ...FIVE_BANDS.map((b) => num(c.rel[b])), num(c.iaf), c.valid ? 1 : 0, c.gammaValid ? 1 : 0, c.deviceQuality ?? '']),
  ]);
  return { name: 'Band Power', columns, rows, note: 'One row per processed 4-s analysis window (2-s step). Absolute power in uV^2; relative = band / total 1-45 Hz. Empty cell = not available.' };
}

export function eventsTable(s: LoadedSession): Table {
  return { name: 'Events', columns: ['onset', 'duration', 'trial_type', 'value', 'phase', 'historical_section', 'timestamp_utc', 'monotonic_ms', 'device_sample_index', 'source'],
    rows: s.events.map((e) => [num(e.onset_s, 8), num(e.duration_s, 8), e.trial_type, e.value, e.phase, e.section, e.utc, e.monotonic_ms, e.device_sample_index, e.source]) };
}
export function artifactsTable(s: LoadedSession): Table {
  return { name: 'Artifacts', columns: ['window_index', 'start_sample', 'end_sample', 'elapsed_start_s', 'code', 'level', 'channel', 'value', 'rule'],
    rows: s.artifacts.map((a) => [a.window, a.start_sample, a.end_sample, num(a.elapsed_start, 6), a.code, a.level, a.channel ?? '', num(a.value), a.rule]),
    note: 'level=detected: measured condition. level=suspected: heuristic signature only. Source samples are never altered.' };
}
export function channelsTable(s: LoadedSession): Table {
  const m = s.manifest;
  return { name: 'channels', columns: ['name', 'type', 'units', 'sampling_frequency', 'low_cutoff', 'high_cutoff', 'notch', 'status', 'status_description', 'order_source'],
    rows: m.channelNames.map((n) => [n, 'EEG', 'uV', m.samplingRate, m.stream === 'raw' ? 2 : null, m.stream === 'raw' ? 45 : null, m.stream === 'raw' ? `${m.lineHz} (device)` : null,
      'good', '', m.device.channelNamesSource]) };
}
export function phaseTable(sum: SessionSummary): Table {
  return { name: 'Phase Comparison', columns: ['phase', 'windows', 'valid_windows', 'seconds', ...FIVE_BANDS.flatMap((b) => [`${b}_abs_mean`, `${b}_rel_mean`, `${b}_z_mean`]), 'iaf_mean_hz', 'entropy_mean', 'theta_alpha', 'theta_beta', 'alpha_beta'],
    rows: sum.phases.map((p) => [p.phase, p.windows, p.validWindows, p.seconds, ...FIVE_BANDS.flatMap((b) => [num(p.absMean[b]), num(p.relMean[b]), num(p.zMean[b] ?? null)]), num(p.iafMean), num(p.entropyMean), num(p.thetaAlpha), num(p.thetaBeta), num(p.alphaBeta)]) };
}
export function zTable(s: LoadedSession): Table {
  const bands = s.manifest.analysis.highGamma ? [...FIVE_BANDS, 'highGamma' as const] : FIVE_BANDS;
  return { name: 'Z-Scores', columns: ['window_index', 'elapsed_seconds', 'phase', 'valid_window', 'z_baseline', ...bands.map((b) => `${b}_z`)],
    rows: s.windows.map((w) => [w.windowIndex, num(w.elapsedCenter), w.phase, w.valid ? 1 : 0, w.zBaseline ?? '', ...bands.map((b) => num(w.z[b] ?? null))]),
    note: 'z = (log10(P) - baseline mean of log10 P) / max(baseline SD, 0.05). Invalid windows have no z.' };
}
export function baselineTable(sum: SessionSummary): Table {
  const rows: Cell[][] = [];
  for (const [k, b] of Object.entries(sum.baselines)) if (b) for (const [band, v] of Object.entries(b.bands)) rows.push([k, b.label, b.windows, b.sufficient ? 1 : 0, band, num(v.mean), num(v.sd), num(v.sdUsed), v.n, v.floored ? 1 : 0, b.reason ?? '']);
  return { name: 'Baseline', columns: ['baseline', 'label', 'valid_windows', 'sufficient', 'band', 'mean_log10_uV2', 'sd_log10', 'sd_used', 'n', 'sd_floored', 'reason'], rows };
}
export function gammaTable(s: LoadedSession, sum: SessionSummary): Table {
  const g = sum.gamma, z = (x: typeof g.whole) => [x.n, num(x.mean), num(x.median), num(x.max), num(x.p95), x.timeAboveSec, x.longestRunSec, x.sustainedEpisodes, x.threshold];
  return { name: 'Gamma Analysis', columns: ['scope', 'n_windows', 'z_mean', 'z_median', 'z_max_valid', 'z_p95', 'seconds_above_threshold', 'longest_sustained_s', 'sustained_episodes', 'threshold'],
    rows: [['whole session (valid windows)', ...z(g.whole)], ['contemplation / manual', ...z(g.contemplation)],
      ['quiet-state gamma abs mean (uV^2)', g.quietWindows, num(g.quietAbsMean)], ['movement/speech windows gamma abs mean (uV^2, NOT pooled)', g.movementOrSpeechWindows, num(g.movementAbsMean)],
      ...s.windows.map((w) => [`window ${w.windowIndex} (${w.phase})`, w.valid ? 1 : 0, num(w.z.gamma ?? null), null, null, null, null, null, null, null])],
    note: g.note };
}
export function qualityTable(s: LoadedSession): Table {
  return { name: 'Signal Quality', columns: ['window_index', 'elapsed_seconds', 'device_quality_score', 'completeness', ...s.manifest.channelNames.map((n) => `${n}_device_status`)],
    rows: s.windows.map((w) => [w.windowIndex, num(w.elapsedCenter), num(w.deviceQualityScore), num(w.completeness), ...w.channels.map((c) => c.deviceQuality ?? '')]) };
}
export function channelStatsTable(s: LoadedSession): Table {
  const rows: Cell[][] = [];
  for (const [i, n] of s.manifest.channelNames.entries()) {
    const cw = s.windows.map((w) => w.channels[i]).filter((c) => c?.valid);
    const mean = (f: (c: (typeof cw)[number]) => number) => { const v = cw.map(f).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    rows.push([n, cw.length, s.windows.length ? cw.length / s.windows.length : null, ...FIVE_BANDS.flatMap((b) => [num(mean((c) => c.abs[b])), num(mean((c) => c.rel[b]))]), num(mean((c) => c.iaf ?? NaN))]);
  }
  return { name: 'Channel Statistics', columns: ['channel', 'valid_windows', 'valid_fraction', ...FIVE_BANDS.flatMap((b) => [`${b}_abs_mean`, `${b}_rel_mean`]), 'iaf_mean_hz'], rows };
}
export function summaryTable(s: LoadedSession, sum: SessionSummary, extra: Record<string, Cell> = {}): Table {
  const m = s.manifest;
  const kv: [string, Cell][] = [
    ['DATA SOURCE', m.simulated ? 'SIMULATED DEVICE — NOT REAL EEG' : 'Neurosity Crown (hardware)'], ['session_id', m.sessionId], ['started_utc', m.startedUtc], ['ended_utc', m.endedUtc], ['timezone', m.timezone],
    ['status', m.status], ['duration_s', num(m.durationSec)], ['configuration', m.protocolTitle], ['condition', m.condition], ['historical_material', m.historicalSections.join(', ')], ['text_version', m.textVersion],
    ['device', `${m.device.nickname} (${m.device.model} ${m.device.modelVersion})`], ['device_id', m.device.deviceId], ['stream', m.stream], ['sampling_rate_hz', m.samplingRate], ['channels', m.channelNames.join(' ')],
    ['samples_acquired', sum.samples.received], ['samples_expected', sum.samples.expected], ['samples_missing', sum.samples.missing], ['signal_completeness', num(sum.samples.completeness)],
    ['windows_total', sum.windows.total], ['windows_valid', sum.windows.valid], ['artifact_free_fraction', num(sum.windows.artifactFreeFraction)],
    ['recording_quality_score', sum.qualityScore.value], ['quality_formula', sum.qualityScore.formula],
    ...FIVE_BANDS.flatMap((b): [string, Cell][] => [[`${b}_abs_mean_uV2`, num(sum.bands[b]?.absMean)], [`${b}_abs_max_uV2`, num(sum.bands[b]?.absMax)], [`${b}_z_mean`, num(sum.bands[b]?.z.mean)], [`${b}_z_max_valid`, num(sum.bands[b]?.z.max)], [`${b}_z_p95`, num(sum.bands[b]?.z.p95)]]),
    ['gamma_sustained_longest_s', sum.gamma.whole.longestRunSec], ['recovery_alpha_ratio_vs_baseline_ec', num(sum.recovery.alphaRatioVsBaselineEC)],
    ...Object.entries(extra), ['disclaimer', sum.disclaimer],
  ];
  return { name: 'Summary', columns: ['field', 'value'], rows: kv };
}
export function methodologyTable(s: LoadedSession): Table {
  const a = s.manifest.analysis;
  const rows: [string, Cell][] = [
    ['analysis window', `${a.windowSec} s, step ${a.stepSec} s (50 % overlap)`],
    ['PSD', `Welch: Hann (periodic) segments of ${a.welch.nperseg} samples, ${a.welch.noverlap} overlap, nfft ${a.welch.nfft}, constant detrend, density scaling (uV^2/Hz), mean of segments. Equivalent to scipy.signal.welch.`],
    ['band power', 'sum of PSD bins with lo <= f < hi multiplied by bin width; bands delta 1-4, theta 4-8, alpha 8-13, beta 13-30, low gamma 30-45 Hz' + (a.highGamma ? ', high gamma 55-95 Hz excluding +/-2 Hz around line harmonics (experimental)' : '')],
    ['high gamma', a.highGammaReason],
    ['filtering', a.preprocess.stream === 'raw' ? 'none applied by the app: the Crown raw stream is notch (50/60 Hz) and 2-45 Hz band-pass filtered on the device (2nd-order Butterworth)' : `zero-phase biquad high-pass ${a.preprocess.highpassHz} Hz and ${a.preprocess.lineHz} Hz notch (+harmonics) applied to analysis copies only`],
    ['relative power', 'band power / total power 1-45 Hz'], ['individual alpha peak', 'max of mean PSD 7-14 Hz with parabolic interpolation; empty if no interior peak'],
    ['spectral entropy', 'normalised Shannon entropy of PSD 1-45 Hz'], ['global values', 'mean over channels valid in that window'],
    ['z-score', 'z = (log10 P - mean)/max(SD, 0.05) using valid windows of the reference baseline; >= 10 windows required; eyes-open phases vs eyes-open baseline, eyes-closed phases vs eyes-closed baseline'],
    ['gamma z', 'computed from gamma_absolute_quiet (channels without suspected EMG/line flags)'],
    ['sustained elevation', 'consecutive valid windows with z >= 2 lasting >= 10 s'],
    ['validity', 'window invalid if completeness < 95 %, accelerometer motion, protocol speech interval, suspected jaw/facial EMG or ocular artifact, fewer than 6 usable channels, or it straddles a phase boundary (phase stats)'],
    ['artifact thresholds', JSON.stringify(a.thresholds)],
    ['missing values', 'empty cell (CSV/XLSX) or n/a (TSV) = not available; nothing is imputed'],
    ['interpretation', 'EEG is a measurement of physiological activity, not a detector of supernatural entities; no statistic here scores contact or attainment'],
  ];
  return { name: 'Methodology', columns: ['item', 'description'], rows };
}
export { fmt };
