import { describe, expect, it } from 'vitest';
import fixture from './fixtures/welch_reference.json';
import { bandPower, defaultWelch, welch } from '../src/dsp/welch';
import { alphaPeak } from '../src/dsp/bands';

const BANDS: Record<string, [number, number]> = { delta: [1, 4], theta: [4, 8], alpha: [8, 13], beta: [13, 30], gamma: [30, 45] };

describe('Welch PSD vs independent SciPy reference', () => {
  for (const c of fixture.cases) {
    it(`${c.name}: PSD matches scipy.signal.welch to 1e-9 relative`, () => {
      const p = welch(c.x, defaultWelch(fixture.fs));
      expect(p.freqs.length).toBe(c.freqs.length);
      const peak = Math.max(...c.psd);
      for (let k = 0; k < c.psd.length; k++) {
        expect(Math.abs(p.psd[k] - c.psd[k])).toBeLessThanOrEqual(1e-9 * peak + 1e-12);
        expect(p.freqs[k]).toBeCloseTo(c.freqs[k], 12);
      }
    });
    it(`${c.name}: band powers match`, () => {
      const p = welch(c.x, defaultWelch(fixture.fs));
      for (const [b, [lo, hi]] of Object.entries(BANDS)) {
        const ref = (c.band_abs as Record<string, number>)[b];
        expect(Math.abs(bandPower(p, lo, hi) - ref)).toBeLessThanOrEqual(1e-9 * Math.max(1, ref));
      }
    });
  }
});

describe('Known-amplitude synthetic signals', () => {
  const fs = 256, n = fs * 4;
  const sine = (f: number, a: number) => Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / fs));
  it('Parseval: a sine of amplitude A integrates to A^2/2 within its band', () => {
    for (const [f, a] of [[10, 20], [6, 15], [20, 8], [40, 3]] as const) {
      const p = welch(sine(f, a), defaultWelch(fs));
      expect(bandPower(p, f - 2, f + 2)).toBeCloseTo((a * a) / 2, 6);
    }
  });
  it('individual alpha peak recovers 10.3 Hz to within 0.15 Hz', () => {
    const p = welch(sine(10.3, 20), defaultWelch(fs));
    expect(Math.abs((alphaPeak(p) ?? 0) - 10.3)).toBeLessThan(0.15);
  });
  it('no alpha peak reported for a pure 20 Hz signal', () => {
    expect(alphaPeak(welch(sine(20, 10), defaultWelch(fs)))).toBeNull();
  });
});
