import { mean, quantile, std } from '../core/util';

/**
 * Individualised Z-scores.
 *
 *   z = (log10(P) - mean_b) / max(sd_b, SD_FLOOR)
 *
 * where P is absolute band power (uV^2) of the analysis window and mean_b / sd_b
 * are the mean and sample SD of log10 band power over the VALID windows of the
 * chosen baseline.  Log-transform: band power is right-skewed and approximately
 * log-normal; differences in log power are ratios.
 *
 * Guards against artificial extremes (documented in EEG_METHODOLOGY.md):
 *  - at least MIN_BASELINE_WINDOWS valid baseline windows are required, else z = null;
 *  - the SD is floored at SD_FLOOR = 0.05 log10 units (a 12 % power change), so a
 *    near-constant baseline cannot inflate z;
 *  - "maximum valid z" is reported only from valid windows.
 */
export const MIN_BASELINE_WINDOWS = 10;
export const SD_FLOOR = 0.05;

export type BaselineKind = 'within_session' | 'eyes_open' | 'eyes_closed' | 'rolling_historical' | 'session_type';
export interface BandBaseline { mean: number; sd: number; sdUsed: number; n: number; floored: boolean; }
export interface Baseline {
  kind: BaselineKind; label: string; windows: number; sufficient: boolean; reason: string | null;
  bands: Record<string, BandBaseline>;
  sourceSessions?: string[];
}

export function buildBaseline(kind: BaselineKind, label: string, rows: Record<string, number>[], bands: string[], sourceSessions?: string[]): Baseline {
  const out: Baseline = { kind, label, windows: rows.length, sufficient: rows.length >= MIN_BASELINE_WINDOWS, reason: null, bands: {}, sourceSessions };
  if (!out.sufficient) out.reason = `Only ${rows.length} valid baseline windows; at least ${MIN_BASELINE_WINDOWS} required.`;
  for (const b of bands) {
    const v = rows.map((r) => r[b]).filter((x) => x > 0 && Number.isFinite(x)).map(Math.log10);
    const m = mean(v), s = std(v);
    const sdUsed = Math.max(Number.isFinite(s) ? s : 0, SD_FLOOR);
    out.bands[b] = { mean: m, sd: s, sdUsed, n: v.length, floored: !(s >= SD_FLOOR) };
  }
  return out;
}

export function zScore(base: Baseline | null, band: string, power: number): number | null {
  if (!base || !base.sufficient) return null;
  const b = base.bands[band]; if (!b || !(b.n >= MIN_BASELINE_WINDOWS) || !(power > 0)) return null;
  return (Math.log10(power) - b.mean) / b.sdUsed;
}

export interface ZSummary {
  n: number; mean: number | null; median: number | null; max: number | null; p95: number | null;
  timeAboveSec: number; longestRunSec: number; sustainedEpisodes: number; threshold: number;
}
/**
 * Summary over valid windows only.  Sustained elevation: a run of consecutive
 * valid windows (step stepSec) with z >= threshold lasting >= minRunSec.
 * Invalid windows break a run.
 */
export function summarizeZ(series: { z: number | null; valid: boolean }[], stepSec: number, threshold = 2, minRunSec = 10): ZSummary {
  const v = series.filter((s) => s.valid && s.z !== null).map((s) => s.z as number);
  let run = 0, longest = 0, episodes = 0, above = 0;
  const close = () => { if (run * stepSec >= minRunSec) episodes++; longest = Math.max(longest, run); run = 0; };
  for (const s of series) {
    if (s.valid && s.z !== null && s.z >= threshold) { run++; above++; } else close();
  }
  close();
  return {
    n: v.length, mean: v.length ? mean(v) : null, median: v.length ? quantile(v, 0.5) : null,
    max: v.length ? Math.max(...v) : null, p95: v.length ? quantile(v, 0.95) : null,
    timeAboveSec: above * stepSec, longestRunSec: longest * stepSec, sustainedEpisodes: episodes, threshold,
  };
}
