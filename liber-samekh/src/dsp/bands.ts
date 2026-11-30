import { bandPower, Psd, welch, WelchConfig } from './welch';

export type BandName = 'delta' | 'theta' | 'alpha' | 'beta' | 'gamma' | 'highGamma';
export const FIVE_BANDS: BandName[] = ['delta', 'theta', 'alpha', 'beta', 'gamma'];

export interface BandDef { name: BandName; lo: number; hi: number; label: string; }
export const BANDS: Record<BandName, BandDef> = {
  delta: { name: 'delta', lo: 1, hi: 4, label: 'Delta 1–4 Hz' },
  theta: { name: 'theta', lo: 4, hi: 8, label: 'Theta 4–8 Hz' },
  alpha: { name: 'alpha', lo: 8, hi: 13, label: 'Alpha 8–13 Hz' },
  beta: { name: 'beta', lo: 13, hi: 30, label: 'Beta 13–30 Hz' },
  gamma: { name: 'gamma', lo: 30, hi: 45, label: 'Low gamma 30–45 Hz' },
  highGamma: { name: 'highGamma', lo: 55, hi: 95, label: 'High gamma 55–95 Hz (experimental)' },
};
/** Denominator of relative power: total power 1-45 Hz (the device band-pass of the `raw` stream is 2-45 Hz). */
export const TOTAL_RANGE: [number, number] = [1, 45];

/**
 * High gamma is offered only when the stored stream is `rawUnfiltered`: the Crown's
 * `raw` stream is band-passed at 45 Hz on the device, so power above 45 Hz in it
 * is filter residue, not signal.  Even with rawUnfiltered the analogue front-end
 * bandwidth of the Crown is not published; the band stays flagged experimental.
 */
export function highGammaAllowed(stream: 'raw' | 'rawUnfiltered', fs: number, lineHz: number): { allowed: boolean; reason: string } {
  if (stream !== 'rawUnfiltered') return { allowed: false, reason: 'Crown `raw` stream is device-filtered 2–45 Hz (Neurosity docs); high gamma not measurable.' };
  if (fs / 2 < 100) return { allowed: false, reason: `Nyquist ${fs / 2} Hz too low.` };
  return { allowed: true, reason: `rawUnfiltered at ${fs} Hz; ${lineHz} Hz harmonics notched; analogue bandwidth unverified — experimental.` };
}

/** Bins within +/-2 Hz of a line-noise harmonic are excluded from high-gamma integration. */
export function bandPowerExcludingLine(p: Psd, lo: number, hi: number, lineHz: number): number {
  const df = p.freqs[1] - p.freqs[0]; let s = 0, n = 0;
  for (let k = 0; k < p.freqs.length; k++) {
    const f = p.freqs[k]; if (f < lo || f >= hi) continue;
    const nearest = Math.round(f / lineHz) * lineHz;
    if (nearest > 0 && Math.abs(f - nearest) <= 2) continue;
    s += p.psd[k]; n++;
  }
  return n ? s * df : NaN;
}

export interface SpectralFeatures {
  abs: Record<BandName, number>;
  rel: Record<BandName, number>;
  total: number;
  iaf: number | null;
  entropy: number;
  slope20to45: number;
}

/** Individual alpha peak: maximum of PSD in 7-14 Hz with parabolic interpolation; null if not a local peak. */
export function alphaPeak(p: Psd): number | null {
  let best = -1, bi = -1;
  for (let k = 1; k < p.freqs.length - 1; k++) {
    const f = p.freqs[k]; if (f < 7 || f > 14) continue;
    if (p.psd[k] > best) { best = p.psd[k]; bi = k; }
  }
  if (bi < 1) return null;
  const a = p.psd[bi - 1], b = p.psd[bi], c = p.psd[bi + 1];
  if (!(b > a && b > c)) return null; // edge maximum: no peak inside the range
  const lo = p.freqs[bi - 1], hi = p.freqs[bi + 1];
  if (lo < 7 || hi > 14) return null;
  const denom = a - 2 * b + c; const delta = denom === 0 ? 0 : (0.5 * (a - c)) / denom;
  return p.freqs[bi] + delta * (p.freqs[1] - p.freqs[0]);
}

/** Normalised Shannon spectral entropy over 1-45 Hz (0 = single line, 1 = flat). */
export function spectralEntropy(p: Psd, lo = 1, hi = 45): number {
  const v: number[] = [];
  for (let k = 0; k < p.freqs.length; k++) if (p.freqs[k] >= lo && p.freqs[k] < hi) v.push(Math.max(0, p.psd[k]));
  const s = v.reduce((a, b) => a + b, 0); if (!(s > 0) || v.length < 2) return NaN;
  let h = 0; for (const x of v) { const q = x / s; if (q > 0) h -= q * Math.log(q); }
  return h / Math.log(v.length);
}

/** Least-squares slope of log10(PSD) against log10(f) between lo and hi (EMG indicator). */
export function logLogSlope(p: Psd, lo = 20, hi = 45): number {
  const xs: number[] = [], ys: number[] = [];
  for (let k = 0; k < p.freqs.length; k++) {
    const f = p.freqs[k]; if (f >= lo && f < hi && p.psd[k] > 0) { xs.push(Math.log10(f)); ys.push(Math.log10(p.psd[k])); }
  }
  const n = xs.length; if (n < 3) return NaN;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  return sxy / sxx;
}

export function spectralFeatures(p: Psd, opts: { highGamma: boolean; lineHz: number }): SpectralFeatures {
  const abs = {} as Record<BandName, number>, rel = {} as Record<BandName, number>;
  const total = bandPower(p, TOTAL_RANGE[0], TOTAL_RANGE[1]);
  for (const b of FIVE_BANDS) { abs[b] = bandPower(p, BANDS[b].lo, BANDS[b].hi); rel[b] = abs[b] / total; }
  if (opts.highGamma) {
    abs.highGamma = bandPowerExcludingLine(p, BANDS.highGamma.lo, BANDS.highGamma.hi, opts.lineHz);
    rel.highGamma = NaN; // not part of the 1-45 Hz denominator
  } else { abs.highGamma = NaN; rel.highGamma = NaN; }
  return { abs, rel, total, iaf: alphaPeak(p), entropy: spectralEntropy(p), slope20to45: logLogSlope(p) };
}

export function channelPsd(x: Float64Array, cfg: WelchConfig): Psd { return welch(x, cfg); }

/** Average several PSDs bin-by-bin (used for the global spectrum of valid channels). */
export function averagePsd(ps: Psd[]): Psd | null {
  if (!ps.length) return null;
  const n = ps[0].psd.length, out = new Float64Array(n);
  for (const p of ps) for (let k = 0; k < n; k++) out[k] += p.psd[k] / ps.length;
  return { freqs: ps[0].freqs, psd: out, segments: ps[0].segments };
}
