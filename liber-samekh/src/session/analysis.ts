import { mean, quantile } from '../core/util';
import type { WindowFeatures } from '../dsp/analyzer';
import { BAND_KEYS_FOR_Z } from '../dsp/analyzer';
import type { BandName } from '../dsp/bands';
import { Baseline, buildBaseline, summarizeZ, zScore, ZSummary } from '../dsp/zscore';
import { computeBaselines, referenceBaseline, SessionEvent, SessionManifest } from './recorder';
import type { FileStore } from './filestore';

export interface LoadedSession { manifest: SessionManifest; windows: WindowFeatures[]; events: SessionEvent[]; artifacts: any[]; }

const parseJsonl = <T>(s: string | null): T[] => (s ?? '').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l) as T]; } catch { return []; } });

export async function loadSession(store: FileStore, id: string): Promise<LoadedSession | null> {
  const m = await store.readText(`sessions/${id}/manifest.json`); if (!m) return null;
  return { manifest: JSON.parse(m), windows: parseJsonl(await store.readText(`sessions/${id}/features.jsonl`)),
    events: parseJsonl(await store.readText(`sessions/${id}/events.jsonl`)), artifacts: parseJsonl(await store.readText(`sessions/${id}/artifacts.jsonl`)) };
}
export async function listSessions(store: FileStore): Promise<SessionManifest[]> {
  const ids = await store.list('sessions'); const out: SessionManifest[] = [];
  for (const id of ids) { const t = await store.readText(`sessions/${id}/manifest.json`); if (t) try { out.push(JSON.parse(t)); } catch { /* corrupt manifest skipped */ } }
  return out.sort((a, b) => b.startedUtc.localeCompare(a.startedUtc));
}
/**
 * Crash recovery: a manifest still marked "recording" when no recorder is active
 * belongs to an interrupted session.  Counts are rebuilt from the files on disk
 * (raw rows, feature windows, events) and the session is marked recovered_incomplete.
 */
export async function recoverIncomplete(store: FileStore, activeId: string | null): Promise<string[]> {
  const recovered: string[] = [];
  for (const m of await listSessions(store)) {
    if (m.status !== 'recording' || m.sessionId === activeId) continue;
    const dir = `sessions/${m.sessionId}`; const parts = (await store.list(`${dir}/raw`)).filter((p) => p.endsWith('.csv'));
    let rows = 0, lastDev = -1;
    for (const p of parts) {
      const t = (await store.readText(`${dir}/raw/${p}`)) ?? ''; const lines = t.split('\n').filter((l) => l && !l.startsWith('sample_index'));
      rows += lines.length; const last = lines[lines.length - 1]; if (last) lastDev = Math.max(lastDev, Number(last.split(',')[1]));
    }
    const windows = parseJsonl<WindowFeatures>(await store.readText(`${dir}/features.jsonl`));
    m.counts.samplesReceived = rows; m.counts.rawParts = parts.length; m.counts.windows = windows.length;
    m.expectedSamples = lastDev + 1; m.counts.samplesMissing = Math.max(0, m.expectedSamples - rows);
    m.durationSec = m.expectedSamples / m.samplingRate; m.status = 'recovered_incomplete';
    m.notes = `${m.notes ? m.notes + ' · ' : ''}Recovered after an interruption; the recording ends at the last sample written to disk.`;
    await store.append(`${dir}/events.jsonl`, JSON.stringify({ onset_s: m.durationSec, duration_s: 0, trial_type: 'recovery_after_interruption', value: 'session recovered on next launch', phase: '', section: '', utc: new Date().toISOString(), monotonic_ms: -1, device_sample_index: lastDev, source: 'system' }) + '\n');
    await store.write(`${dir}/manifest.json`, JSON.stringify(m, null, 1));
    recovered.push(m.sessionId);
  }
  return recovered;
}
export async function deleteSession(store: FileStore, id: string) { await store.removeDir(`sessions/${id}`); }

export interface PhaseStats {
  phase: string; windows: number; validWindows: number; seconds: number;
  absMean: Partial<Record<BandName, number>>; relMean: Partial<Record<BandName, number>>;
  zMean: Partial<Record<BandName, number | null>>; iafMean: number | null; entropyMean: number | null;
  thetaAlpha: number | null; thetaBeta: number | null; alphaBeta: number | null;
}
export interface SessionSummary {
  schema: 'discoveryscience.libersamekh.summary/1'; sessionId: string; simulated: boolean; generatedUtc: string;
  durationSec: number; samples: { received: number; expected: number; missing: number; completeness: number };
  windows: { total: number; valid: number; artifactFree: number; validFraction: number; artifactFreeFraction: number };
  qualityScore: { value: number; formula: string; components: Record<string, number> };
  baselines: { eyesOpen: Baseline | null; eyesClosed: Baseline | null; withinSession: Baseline | null; historical: Baseline | null };
  bands: Partial<Record<BandName, { absMean: number | null; absMax: number | null; relMean: number | null; z: ZSummary }>>;
  phases: PhaseStats[];
  gamma: { quietWindows: number; movementOrSpeechWindows: number; quietAbsMean: number | null; movementAbsMean: number | null;
    contemplation: ZSummary; whole: ZSummary; note: string };
  recovery: { alphaRatioVsBaselineEC: number | null; thetaRatioVsBaselineEC: number | null; gammaRatioVsBaselineEC: number | null };
  artifactCounts: Record<string, { detected: number; suspected: number }>;
  disclaimer: string;
}

const bandVal = (w: WindowFeatures, b: BandName) => (b === 'gamma' ? w.gammaAbsQuiet ?? NaN : w.global.abs[b]);
const finite = (v: number[]) => v.filter(Number.isFinite);
const m0 = (v: number[]) => { const f = finite(v); return f.length ? mean(f) : null; };
const max0 = (v: number[]) => { const f = finite(v); return f.length ? Math.max(...f) : null; };

/**
 * Post-hoc analysis.  Z-scores are RECOMPUTED for every window against the final
 * baselines (the live values shown during a session use the baseline available at
 * that moment).  Exported z columns are these post-hoc values, so every statistic
 * can be reproduced from eeg_features.csv + baseline.json.
 */
export function analyzeSession(s: LoadedSession, historical: Baseline | null = null, zThreshold = 2): SessionSummary {
  const m = s.manifest, w = s.windows, step = m.analysis.stepSec;
  const bands = BAND_KEYS_FOR_Z(m.analysis);
  const bl = computeBaselines(w, bands);
  for (const x of w) {
    const ref = referenceBaseline(bl, x.phase);
    x.zBaseline = ref?.label ?? null; x.z = {};
    for (const b of bands) x.z[b] = x.valid && ref ? zScore(ref, b, bandVal(x, b)) : null;
  }
  const valid = w.filter((x) => x.valid);
  const artifactFree = w.filter((x) => x.flags.length === 0).length;
  const completeness = m.expectedSamples > 0 ? m.counts.samplesReceived / m.expectedSamples : 0;
  const dq = m0(w.map((x) => x.deviceQualityScore ?? NaN));
  const vf = w.length ? valid.length / w.length : 0;
  const quality = 100 * (0.4 * Math.min(1, completeness) + 0.4 * vf + 0.2 * (dq ?? vf));
  const bandStats: SessionSummary['bands'] = {};
  for (const b of bands) bandStats[b] = {
    absMean: m0(valid.map((x) => bandVal(x, b))), absMax: max0(valid.map((x) => bandVal(x, b))), relMean: m0(valid.map((x) => x.global.rel[b])),
    z: summarizeZ(w.map((x) => ({ z: x.z[b] ?? null, valid: x.valid })), step, zThreshold),
  };
  const phases = [...new Set(w.map((x) => x.phase))].map((p): PhaseStats => {
    const pw = w.filter((x) => x.phase === p), pv = pw.filter((x) => x.valid && !x.reasons.includes('straddles_phase_boundary'));
    const avg = (f: (x: WindowFeatures) => number) => m0(pv.map(f));
    return { phase: p, windows: pw.length, validWindows: pv.length, seconds: pw.length * step,
      absMean: Object.fromEntries(bands.map((b) => [b, avg((x) => bandVal(x, b))])), relMean: Object.fromEntries(bands.map((b) => [b, avg((x) => x.global.rel[b])])),
      zMean: Object.fromEntries(bands.map((b) => [b, m0(pv.map((x) => x.z[b] ?? NaN))])), iafMean: avg((x) => x.global.iaf ?? NaN), entropyMean: avg((x) => x.global.entropy),
      thetaAlpha: avg((x) => x.global.thetaAlpha), thetaBeta: avg((x) => x.global.thetaBeta), alphaBeta: avg((x) => x.global.alphaBeta) };
  });
  const moveSpeech = w.filter((x) => x.flags.some((f) => f.code === 'head_movement' || f.code === 'speech_interval'));
  const contemplation = w.filter((x) => x.phase === 'contemplation' || x.phase === 'manual');
  const ph = (p: string) => phases.find((x) => x.phase === p);
  const ratio = (b: BandName) => { const r = ph('recovery')?.absMean[b], e = ph('baseline_ec')?.absMean[b]; return r && e ? r / e : null; };
  const counts: SessionSummary['artifactCounts'] = {};
  for (const x of w) for (const f of x.flags) { const c = (counts[f.code] ??= { detected: 0, suspected: 0 }); c[f.level]++; }
  return {
    schema: 'discoveryscience.libersamekh.summary/1', sessionId: m.sessionId, simulated: m.simulated, generatedUtc: new Date().toISOString(),
    durationSec: m.durationSec,
    samples: { received: m.counts.samplesReceived, expected: m.expectedSamples, missing: Math.max(0, m.expectedSamples - m.counts.samplesReceived), completeness },
    windows: { total: w.length, valid: valid.length, artifactFree, validFraction: vf, artifactFreeFraction: w.length ? artifactFree / w.length : 0 },
    qualityScore: { value: Math.round(quality * 10) / 10, formula: '100 x (0.4 x sample completeness + 0.4 x valid-window fraction + 0.2 x mean device signal-quality score [great=1, good=0.75, bad=0.25, noContact=0; valid-window fraction if unavailable])',
      components: { completeness, validWindowFraction: vf, deviceQuality: dq ?? NaN } },
    baselines: { eyesOpen: bl.eo, eyesClosed: bl.ec, withinSession: bl.all, historical },
    bands: bandStats, phases,
    gamma: { quietWindows: valid.filter((x) => x.gammaAbsQuiet !== null).length, movementOrSpeechWindows: moveSpeech.length,
      quietAbsMean: m0(valid.map((x) => x.gammaAbsQuiet ?? NaN)), movementAbsMean: m0(moveSpeech.map((x) => x.global.abs.gamma)),
      contemplation: summarizeZ(contemplation.map((x) => ({ z: x.z.gamma ?? null, valid: x.valid })), step, zThreshold),
      whole: summarizeZ(w.map((x) => ({ z: x.z.gamma ?? null, valid: x.valid })), step, zThreshold),
      note: 'Quiet-state gamma uses only valid windows (no movement, speech, ocular or jaw flags) and only channels without a suspected EMG or line-noise signature. Movement/speech windows are reported separately and never pooled with quiet-state values. Consumer EEG cannot fully separate scalp-muscle activity from cortical gamma.' },
    recovery: { alphaRatioVsBaselineEC: ratio('alpha'), thetaRatioVsBaselineEC: ratio('theta'), gammaRatioVsBaselineEC: ratio('gamma') },
    artifactCounts: counts,
    disclaimer: 'EEG measures electrical activity at the scalp. These statistics describe physiological signals and recording quality only. They are not evidence of, or a score for, spiritual attainment or contact with any being.',
  };
}

/** Rolling historical baseline: valid baseline windows from the last N sessions of a protocol. */
export function historicalBaseline(sessions: LoadedSession[], protocolId: string | null, bands: string[], n = 10): Baseline | null {
  const pick = sessions.filter((s) => !protocolId || s.manifest.protocolId === protocolId).slice(0, n);
  const rows = pick.flatMap((s) => s.windows.filter((w) => w.valid && (w.phase === 'baseline_ec' || w.phase === 'baseline_eo'))
    .map((w) => Object.fromEntries(bands.map((b) => [b, bandVal(w, b as BandName)]))));
  if (!rows.length) return null;
  return buildBaseline(protocolId ? 'session_type' : 'rolling_historical', protocolId ? `Session-type baseline (${protocolId}, last ${pick.length})` : `Rolling historical baseline (last ${pick.length} sessions)`, rows, bands, pick.map((s) => s.manifest.sessionId));
}
export { quantile };
