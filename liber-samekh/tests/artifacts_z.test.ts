import { describe, expect, it } from 'vitest';
import { analyzeWindow, defaultAnalysis } from '../src/dsp/analyzer';
import { buildBaseline, summarizeZ, zScore, SD_FLOOR } from '../src/dsp/zscore';
import { SimulatedSignal, Rng } from '../src/eeg/simulated';
import { notch, filtfilt } from '../src/dsp/filters';
import { welch, defaultWelch, bandPower } from '../src/dsp/welch';
import { csvCell } from '../src/export/tables';

const names = ['CP3', 'C3', 'F5', 'PO3', 'PO4', 'F6', 'C4', 'CP4'];
function win(mod?: (c: number, i: number, v: number) => number, extra: Partial<Parameters<typeof analyzeWindow>[0]> = {}) {
  const sig = new SimulatedSignal({ seed: 3 }); sig.next(512); const raw = sig.next(1024);
  const data = raw.map((ch, c) => Float64Array.from(ch, (v, i) => (mod ? mod(c, i, v) : v)));
  return analyzeWindow({ windowIndex: 0, startSample: 0, endSample: 1023, elapsedStart: 0, utcStartMs: 0, channelNames: names, data, expectedSamples: 1024, presentSamples: 1024,
    phase: 'manual', section: '', eyes: 'unknown', deviceQuality: null, deviceQualityScore: null, acc: null, speech: false, focus: null, calm: null, ...extra }, defaultAnalysis());
}
const codes = (w: ReturnType<typeof win>) => w.flags.map((f) => `${f.code}:${f.level}`);

describe('Artifact annotation', () => {
  it('a clean simulated window is valid', () => { const w = win(); expect(w.valid).toBe(true); expect(w.channels.every((c) => c.valid)).toBe(true); });
  it('flatline and saturation are DETECTED and exclude only that channel', () => {
    const w = win((c, _i, v) => (c === 0 ? 5 : c === 1 ? 2500 : v));
    expect(codes(w)).toContain('flatline:detected'); expect(codes(w)).toContain('saturation:detected');
    expect(w.channels[0].valid).toBe(false); expect(w.channels[1].valid).toBe(false); expect(w.valid).toBe(true); // 6 channels remain
  });
  it('a frontal blink is a SUSPECTED eye movement and invalidates the window', () => {
    const w = win((c, i, v) => (names[c].startsWith('F') && i > 400 && i < 480 ? v + 200 * Math.sin((Math.PI * (i - 400)) / 80) : v));
    expect(codes(w)).toContain('eye_movement:suspected'); expect(w.valid).toBe(false);
  });
  it('broadband high-frequency noise on all channels is SUSPECTED EMG / jaw, excluded from gamma', () => {
    const r = new Rng(9); const w = win((_c, _i, v) => v + 30 * r.gauss());
    expect(codes(w)).toContain('muscle_emg:suspected'); expect(codes(w)).toContain('jaw_or_facial:suspected');
    expect(w.gammaAbsQuiet).toBeNull(); expect(w.valid).toBe(false);
  });
  it('accelerometer motion, missing samples and protocol speech are DETECTED', () => {
    expect(codes(win(undefined, { acc: { magStd: 0.2, pitchRange: 12, rollRange: 1 } }))).toContain('head_movement:detected');
    expect(codes(win(undefined, { presentSamples: 900 }))).toContain('missing_samples:detected');
    const s = win(undefined, { speech: true }); expect(codes(s)).toContain('speech_interval:detected'); expect(s.valid).toBe(false);
  });
});

describe('Z-score engine', () => {
  it('needs at least 10 baseline windows', () => {
    const b = buildBaseline('within_session', 't', Array.from({ length: 9 }, () => ({ alpha: 10 })), ['alpha']);
    expect(b.sufficient).toBe(false); expect(zScore(b, 'alpha', 20)).toBeNull();
  });
  it('floors negligible baseline variance so z cannot explode', () => {
    const b = buildBaseline('within_session', 't', Array.from({ length: 20 }, (_, i) => ({ alpha: 10 + i * 1e-9 })), ['alpha']);
    expect(b.bands.alpha.floored).toBe(true); expect(b.bands.alpha.sdUsed).toBe(SD_FLOOR);
    expect(zScore(b, 'alpha', 100)).toBeCloseTo(1 / SD_FLOOR, 6); // log10(100/10) / 0.05 = 20, finite
  });
  it('z uses log10 power against the baseline mean and SD', () => {
    const rows = [5, 10, 20, 10, 5, 20, 10, 10, 5, 20].map((a) => ({ alpha: a })); const b = buildBaseline('within_session', 't', rows, ['alpha']);
    const logs = rows.map((r) => Math.log10(r.alpha)), m = logs.reduce((x, y) => x + y) / 10, sd = Math.sqrt(logs.reduce((x, y) => x + (y - m) ** 2, 0) / 9);
    expect(zScore(b, 'alpha', 40)).toBeCloseTo((Math.log10(40) - m) / sd, 10);
  });
  it('sustained elevation counts only consecutive valid windows', () => {
    const s = [2.5, 2.6, 2.7, 2.8, 2.9, 3, 1, 2.5, 2.5].map((z, i) => ({ z, valid: i !== 3 }));
    const r = summarizeZ(s, 2, 2, 6); expect(r.longestRunSec).toBe(6); expect(r.sustainedEpisodes).toBe(1); // the invalid 4th window breaks the run expect(r.max).toBe(3);
    const r2 = summarizeZ(s.map((x) => ({ ...x, valid: true })), 2, 2, 10); expect(r2.longestRunSec).toBe(12); expect(r2.sustainedEpisodes).toBe(1);
  });
});

describe('Filters and CSV', () => {
  it('60 Hz notch removes line noise by > 30 dB without touching alpha', () => {
    const fs = 256, x = Float64Array.from({ length: 2048 }, (_, i) => 10 * Math.sin((2 * Math.PI * 10 * i) / fs) + 10 * Math.sin((2 * Math.PI * 60 * i) / fs));
    const y = filtfilt(x, notch(fs, 60, 30)); const pX = welch(x, defaultWelch(fs)), pY = welch(y.subarray(256, 1792), defaultWelch(fs));
    expect(10 * Math.log10(bandPower(pX, 58, 62) / bandPower(pY, 58, 62))).toBeGreaterThan(30);
    expect(bandPower(pY, 8, 12) / bandPower(pX, 8, 12)).toBeGreaterThan(0.95);
  });
  it('CSV cells escape quotes/commas and never write NaN', () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""'); expect(csvCell(NaN)).toBe(''); expect(csvCell(null)).toBe(''); expect(csvCell(0)).toBe('0');
  });
});

describe('Transient muscle bursts', () => {
  it('a 1.5-s broadband burst inside a 4-s window is flagged and gamma is excluded', () => {
    const r = new Rng(21); const w = win((_c, i, v) => (i > 400 && i < 784 ? v + 30 * r.gauss() : v));
    expect(codes(w)).toContain('muscle_emg:suspected'); expect(w.gammaAbsQuiet).toBeNull();
  });
});
