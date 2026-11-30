/**
 * Biquad IIR filters (RBJ audio-EQ cookbook) applied forward and backward
 * (zero phase, like scipy.signal.filtfilt without padding).  Used only when the
 * stored stream is the Crown's `rawUnfiltered`; the Crown's `raw` stream is
 * already notch- and 2-45 Hz band-pass filtered on the device (SRC-NEUROSITY-SDK).
 */
export interface Biquad { b0: number; b1: number; b2: number; a1: number; a2: number; }

export function notch(fs: number, f0: number, q = 30): Biquad {
  const w = (2 * Math.PI * f0) / fs, alpha = Math.sin(w) / (2 * q), cos = Math.cos(w), a0 = 1 + alpha;
  return { b0: 1 / a0, b1: (-2 * cos) / a0, b2: 1 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}
export function highpass(fs: number, f0: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * f0) / fs, alpha = Math.sin(w) / (2 * q), cos = Math.cos(w), a0 = 1 + alpha;
  return { b0: (1 + cos) / 2 / a0, b1: -(1 + cos) / a0, b2: (1 + cos) / 2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}
export function lowpass(fs: number, f0: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * f0) / fs, alpha = Math.sin(w) / (2 * q), cos = Math.cos(w), a0 = 1 + alpha;
  return { b0: (1 - cos) / 2 / a0, b1: (1 - cos) / a0, b2: (1 - cos) / 2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}

export function applyBiquad(x: Float64Array, f: Biquad): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = x[0] ?? 0, x2 = x1, y1 = 0, y2 = 0;
  // initialise to steady state for a constant input equal to x[0] (reduces edge transients)
  const dcGain = (f.b0 + f.b1 + f.b2) / (1 + f.a1 + f.a2);
  y1 = y2 = (x[0] ?? 0) * dcGain;
  for (let i = 0; i < x.length; i++) {
    const v = f.b0 * x[i] + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
export function filtfilt(x: Float64Array, f: Biquad): Float64Array {
  const fwd = applyBiquad(x, f);
  fwd.reverse();
  const back = applyBiquad(fwd, f);
  return back.reverse();
}

export interface PreprocessConfig {
  stream: 'raw' | 'rawUnfiltered';
  lineHz: 50 | 60;
  /** Only applied to rawUnfiltered. */
  highpassHz: number;
  notchHarmonics: boolean;
}
export const defaultPreprocess = (stream: 'raw' | 'rawUnfiltered', lineHz: 50 | 60 = 60): PreprocessConfig =>
  ({ stream, lineHz, highpassHz: 1, notchHarmonics: true });

export function preprocess(x: Float64Array, fs: number, cfg: PreprocessConfig): Float64Array {
  if (cfg.stream === 'raw') return x; // device already filtered; do not filter twice
  let y = filtfilt(x, highpass(fs, cfg.highpassHz));
  for (let h = cfg.lineHz; h < fs / 2 - 1; h += cfg.lineHz) {
    y = filtfilt(y, notch(fs, h, 30));
    if (!cfg.notchHarmonics) break;
  }
  return y;
}
