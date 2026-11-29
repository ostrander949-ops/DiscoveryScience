import { averagePsd, BandName, BANDS, FIVE_BANDS, spectralFeatures, SpectralFeatures, highGammaAllowed } from './bands';
import { defaultWelch, Psd, welch, WelchConfig } from './welch';
import { annotateWindow, ArtifactFlag, ArtifactThresholds, DEFAULT_THRESHOLDS, windowValidity } from './artifacts';
import { filtfilt, lowpass, highpass, preprocess, PreprocessConfig, defaultPreprocess } from './filters';
import { mean } from '../core/util';

export interface AnalysisConfig {
  fs: number;
  windowSec: number;     // analysis window length
  stepSec: number;       // window step (50 % overlap of 4-s windows = 2 s)
  welch: WelchConfig;
  preprocess: PreprocessConfig;
  highGamma: boolean;
  highGammaReason: string;
  thresholds: ArtifactThresholds;
  minValidChannels: number;
  spectrumMaxHz: number; // PSD bins kept for spectrogram
}
export function defaultAnalysis(fs = 256, stream: 'raw' | 'rawUnfiltered' = 'raw', lineHz: 50 | 60 = 60): AnalysisConfig {
  const hg = highGammaAllowed(stream, fs, lineHz);
  return {
    fs, windowSec: 4, stepSec: 2, welch: defaultWelch(fs), preprocess: defaultPreprocess(stream, lineHz),
    highGamma: hg.allowed, highGammaReason: hg.reason, thresholds: { ...DEFAULT_THRESHOLDS }, minValidChannels: 6,
    spectrumMaxHz: hg.allowed ? 100 : 45,
  };
}

export type Bands = Record<BandName, number>;
export interface ChannelFeatures {
  name: string; abs: Bands; rel: Bands; total: number; iaf: number | null; entropy: number; slope: number;
  valid: boolean; gammaValid: boolean; deviceQuality: string | null;
}
export interface WindowFeatures {
  windowIndex: number; startSample: number; endSample: number;
  elapsedStart: number; elapsedCenter: number; utcCenterMs: number;
  phase: string; section: string; eyes: 'open' | 'closed' | 'unknown';
  completeness: number; deviceQualityScore: number | null;
  channels: ChannelFeatures[];
  global: { abs: Bands; rel: Bands; total: number; iaf: number | null; entropy: number; thetaAlpha: number; thetaBeta: number; alphaBeta: number };
  gammaAbsQuiet: number | null;   // low gamma over gamma-valid channels only
  z: Partial<Record<BandName, number | null>>; zBaseline: string | null;
  flags: ArtifactFlag[]; valid: boolean; reasons: string[];
  focus: number | null; calm: number | null;
  spectrum: number[]; // global PSD, 0..spectrumMaxHz, uV^2/Hz
}

export interface WindowInput {
  windowIndex: number; startSample: number; endSample: number; elapsedStart: number; utcStartMs: number;
  channelNames: string[]; data: Float64Array[]; expectedSamples: number; presentSamples: number;
  phase: string; section: string; eyes: 'open' | 'closed' | 'unknown';
  deviceQuality: Record<string, string> | null; deviceQualityScore: number | null;
  acc: { magStd: number; pitchRange: number; rollRange: number } | null;
  speech: boolean; focus: number | null; calm: number | null;
}

const QUALITY_SCORE: Record<string, number> = { great: 1, good: 0.75, bad: 0.25, noContact: 0 };
export const deviceQualityScore = (q: Record<string, string> | null): number | null => {
  if (!q) return null; const v = Object.values(q).map((s) => QUALITY_SCORE[s]).filter((x) => x !== undefined);
  return v.length ? mean(v) : null;
};

function linePeak(p: Psd, lineHz: number): number {
  const df = p.freqs[1] - p.freqs[0]; const k = Math.round(lineHz / df);
  if (k + 6 >= p.psd.length) return NaN;
  const neigh = [p.psd[k - 6], p.psd[k - 5], p.psd[k - 4], p.psd[k + 4], p.psd[k + 5], p.psd[k + 6]];
  return p.psd[k] / (neigh.reduce((a, b) => a + b, 0) / neigh.length);
}

/** max / lower-quartile RMS over non-overlapping blocks (edge blocks excluded to avoid filter transients). */
export function burstRatio(x: Float64Array, block: number): number {
  const r: number[] = [];
  for (let o = block; o + block <= x.length - block; o += block) { let s = 0; for (let k = 0; k < block; k++) s += x[o + k] ** 2; r.push(Math.sqrt(s / block)); }
  if (r.length < 3) return 1; const sorted = [...r].sort((a, b) => a - b); const med = sorted[Math.floor((sorted.length - 1) * 0.25)]; // lower quartile: robust to bursts covering half the window
  return med > 0 ? Math.max(...r) / med : 1;
}

export function analyzeWindow(inp: WindowInput, cfg: AnalysisConfig): WindowFeatures {
  const specs: SpectralFeatures[] = [], psds: Psd[] = [], low: Float64Array[] = [], lineRatios: number[] = [];
  const lp = lowpass(cfg.fs, 4), hp = highpass(cfg.fs, 25); const bursts: number[] = [];
  const pre = inp.data.map((x) => preprocess(x, cfg.fs, cfg.preprocess));
  pre.forEach((x, i) => {
    const p = welch(x, cfg.welch);
    psds.push(p);
    specs.push(spectralFeatures(p, { highGamma: cfg.highGamma, lineHz: cfg.preprocess.lineHz }));
    low.push(filtfilt(x, lp)); bursts.push(burstRatio(filtfilt(x, hp), Math.round(cfg.fs / 2)));
    if (cfg.preprocess.stream === 'rawUnfiltered') lineRatios.push(linePeak(welch(inp.data[i], cfg.welch), cfg.preprocess.lineHz));
  });
  const completeness = inp.expectedSamples > 0 ? Math.min(1, inp.presentSamples / inp.expectedSamples) : 0;
  const flags = annotateWindow(
    inp.channelNames.map((name, i) => ({ name, x: pre[i], xLow: low[i], spec: specs[i], deviceQuality: inp.deviceQuality?.[name],
      linePeakRatio: lineRatios.length ? lineRatios[i] : undefined, hfBurstRatio: bursts[i] })),
    { completeness, acc: inp.acc, speech: inp.speech, thresholds: cfg.thresholds });
  const v = windowValidity(inp.channelNames, flags, cfg.minValidChannels);

  const channels: ChannelFeatures[] = inp.channelNames.map((name, i) => ({
    name, abs: specs[i].abs, rel: specs[i].rel, total: specs[i].total, iaf: specs[i].iaf, entropy: specs[i].entropy,
    slope: specs[i].slope20to45, valid: v.validChannels.includes(name), gammaValid: v.gammaValidChannels.includes(name),
    deviceQuality: inp.deviceQuality?.[name] ?? null,
  }));
  const use = channels.filter((c) => c.valid);
  const useIdx = use.map((c) => inp.channelNames.indexOf(c.name));
  const avg = averagePsd(useIdx.map((i) => psds[i]));
  const g = avg ? spectralFeatures(avg, { highGamma: cfg.highGamma, lineHz: cfg.preprocess.lineHz }) : null;
  const nan = () => Object.fromEntries([...FIVE_BANDS, 'highGamma'].map((b) => [b, NaN])) as Bands;
  const gAbs = use.length ? (Object.fromEntries([...FIVE_BANDS, 'highGamma'].map((b) => [b, mean(use.map((c) => c.abs[b as BandName]))])) as Bands) : nan();
  const gRel = use.length ? (Object.fromEntries([...FIVE_BANDS, 'highGamma'].map((b) => [b, mean(use.map((c) => c.rel[b as BandName]))])) as Bands) : nan();
  const gv = channels.filter((c) => c.gammaValid);
  const spectrum: number[] = [];
  if (avg) for (let k = 0; k < avg.freqs.length && avg.freqs[k] <= cfg.spectrumMaxHz; k++) spectrum.push(avg.psd[k]);
  return {
    windowIndex: inp.windowIndex, startSample: inp.startSample, endSample: inp.endSample,
    elapsedStart: inp.elapsedStart, elapsedCenter: inp.elapsedStart + cfg.windowSec / 2, utcCenterMs: inp.utcStartMs + (cfg.windowSec * 1000) / 2,
    phase: inp.phase, section: inp.section, eyes: inp.eyes, completeness, deviceQualityScore: inp.deviceQualityScore,
    channels,
    global: { abs: gAbs, rel: gRel, total: use.length ? mean(use.map((c) => c.total)) : NaN, iaf: g?.iaf ?? null, entropy: g?.entropy ?? NaN,
      thetaAlpha: gAbs.theta / gAbs.alpha, thetaBeta: gAbs.theta / gAbs.beta, alphaBeta: gAbs.alpha / gAbs.beta },
    gammaAbsQuiet: v.valid && gv.length >= cfg.minValidChannels ? mean(gv.map((c) => c.abs.gamma)) : null,
    z: {}, zBaseline: null, flags, valid: v.valid, reasons: v.reasons, focus: inp.focus, calm: inp.calm, spectrum,
  };
}

export const BAND_KEYS_FOR_Z = (cfg: AnalysisConfig): BandName[] => (cfg.highGamma ? [...FIVE_BANDS, 'highGamma'] : [...FIVE_BANDS]);
export { BANDS, FIVE_BANDS };
