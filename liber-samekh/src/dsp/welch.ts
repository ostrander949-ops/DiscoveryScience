import { fft, isPow2 } from './fft';

export interface WelchConfig {
  fs: number;          // sampling rate (Hz)
  nperseg: number;     // segment length (samples)
  noverlap: number;    // overlap (samples)
  nfft: number;        // FFT length (>= nperseg, power of two)
  window: 'hann';
  detrend: 'constant'; // subtract segment mean
  scaling: 'density';  // V^2/Hz
}

/** The documented default: 2-s Hann segments, 50 % overlap, 512-point FFT, on 4-s analysis windows. */
export const defaultWelch = (fs: number): WelchConfig => {
  const nperseg = nextPow2(Math.round(fs * 2));
  return { fs, nperseg, noverlap: nperseg / 2, nfft: nperseg, window: 'hann', detrend: 'constant', scaling: 'density' };
};
export function nextPow2(n: number) { let p = 1; while (p < n) p <<= 1; return p; }

const hannCache = new Map<number, Float64Array>();
/** Periodic Hann window (scipy.signal.get_window('hann', N), i.e. sym=False). */
export function hann(n: number): Float64Array {
  let w = hannCache.get(n);
  if (!w) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    hannCache.set(n, w);
  }
  return w;
}

export interface Psd { freqs: Float64Array; psd: Float64Array; segments: number; }

/**
 * Welch PSD, numerically equivalent to
 * scipy.signal.welch(x, fs, window='hann', nperseg, noverlap, nfft, detrend='constant',
 *                    return_onesided=True, scaling='density', average='mean').
 */
export function welch(x: ArrayLike<number>, cfg: WelchConfig): Psd {
  const { fs, nperseg, noverlap, nfft } = cfg;
  if (!isPow2(nfft) || nfft < nperseg) throw new Error('nfft must be a power of two >= nperseg');
  const step = nperseg - noverlap;
  const nseg = x.length < nperseg ? 0 : Math.floor((x.length - nperseg) / step) + 1;
  const nfreq = nfft / 2 + 1;
  const acc = new Float64Array(nfreq);
  const w = hann(nperseg);
  let wss = 0; for (let i = 0; i < nperseg; i++) wss += w[i] * w[i];
  const scale = 1 / (fs * wss);
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  for (let s = 0; s < nseg; s++) {
    const off = s * step;
    let m = 0; for (let i = 0; i < nperseg; i++) m += x[off + i]; m /= nperseg;
    re.fill(0); im.fill(0);
    for (let i = 0; i < nperseg; i++) re[i] = (x[off + i] - m) * w[i];
    fft(re, im);
    for (let k = 0; k < nfreq; k++) acc[k] += (re[k] * re[k] + im[k] * im[k]) * scale;
  }
  const psd = new Float64Array(nfreq);
  for (let k = 0; k < nfreq; k++) {
    let v = nseg ? acc[k] / nseg : NaN;
    if (k !== 0 && !(nfft % 2 === 0 && k === nfreq - 1)) v *= 2; // one-sided
    psd[k] = v;
  }
  const freqs = new Float64Array(nfreq);
  for (let k = 0; k < nfreq; k++) freqs[k] = (k * fs) / nfft;
  return { freqs, psd, segments: nseg };
}

/**
 * Band power = sum of PSD bins with lo <= f < hi, times the bin width (rectangle rule).
 * Documented in EEG_METHODOLOGY.md; the Python reference uses the identical rule.
 */
export function bandPower(p: Psd, lo: number, hi: number): number {
  const df = p.freqs[1] - p.freqs[0];
  let s = 0, n = 0;
  for (let k = 0; k < p.freqs.length; k++) { const f = p.freqs[k]; if (f >= lo && f < hi) { s += p.psd[k]; n++; } }
  return n ? s * df : NaN;
}
