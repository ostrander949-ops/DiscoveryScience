import type { FileStore } from '../session/filestore';
import type { LoadedSession, SessionSummary } from '../session/analysis';
import { analyzeSession } from '../session/analysis';
import { APP_VERSION } from '../session/recorder';
import * as T from './tables';
import { toCsv, toTsv, Table, Cell } from './tables';
import { writeXlsx, SheetSource, tableSource, MAX_DATA_ROWS } from './xlsx';
import { ByteSink, MemorySink, ZipStream } from './zipstream';
import { writeEdf } from './edf';

export interface ExportContext {
  astronomy?: unknown; historical?: unknown; journal?: unknown[];
  includeEdf?: boolean; includeBids?: boolean; maxXlsxRawRows?: number;
}

/** Stream the raw parts as one CSV (single header). */
export async function* rawCsvChunks(store: FileStore, s: LoadedSession): AsyncGenerator<string> {
  const dir = `sessions/${s.manifest.sessionId}/raw`; const parts = (await store.list(dir)).filter((p) => p.endsWith('.csv')).sort();
  let first = true;
  for (const p of parts) {
    const t = (await store.readText(`${dir}/${p}`)) ?? ''; if (!t) continue;
    const nl = t.indexOf('\n');
    yield first ? t : t.slice(nl + 1);
    first = false;
  }
}
async function* rawRows(store: FileStore, s: LoadedSession, limit: number): AsyncGenerator<Cell[]> {
  let n = 0;
  for await (const chunk of rawCsvChunks(store, s)) {
    const lines = chunk.split('\n');
    for (const l of lines) {
      if (!l || l.startsWith('sample_index')) continue;
      if (n++ >= limit) return;
      yield l.split(',').map((v, i) => (i >= 7 && i <= 9 ? v : v === '' ? null : Number(v)));
    }
  }
}
export function rawHeader(s: LoadedSession): string[] {
  return ['sample_index', 'device_sample_index', 'packet_index', 'timestamp_device_utc_ms', 'timestamp_receipt_utc_ms', 'monotonic_ms', 'elapsed_seconds',
    'phase', 'historical_section', 'connection_state', ...s.manifest.channelNames.map((n) => `${n}_uV`), 'signal_quality_score', 'movement_flag'];
}
async function loadAllSamples(store: FileStore, s: LoadedSession): Promise<Float64Array[]> {
  const n = s.manifest.expectedSamples || s.manifest.counts.samplesReceived, ch = s.manifest.channelNames.length;
  const out = Array.from({ length: ch }, () => new Float64Array(n).fill(NaN));
  for await (const r of rawRows(store, s, Infinity)) { const di = r[1] as number; if (di >= 0 && di < n) for (let c = 0; c < ch; c++) out[c][di] = (r[10 + c] as number) ?? NaN; }
  return out;
}

export function readme(s: LoadedSession, sum: SessionSummary, files: string[]): string {
  const m = s.manifest;
  return `LIBER SAMEKH — THE BORNLESS ONE · EEG research export
Discovery Science, Inc. · app ${APP_VERSION}

${m.simulated ? '*** SIMULATED DEVICE: these files contain SYNTHETIC data from the built-in simulator, not EEG. ***\n' : ''}
Session ${m.sessionId}
Started ${m.startedUtc} (UTC) · time zone ${m.timezone} · duration ${m.durationSec.toFixed(1)} s · status ${m.status}
Configuration: ${m.protocolTitle} (${m.condition})
Device: ${m.device.nickname} · ${m.device.model} ${m.device.modelVersion} · stream "${m.stream}" at ${m.samplingRate} Hz
Channel order (from ${m.device.channelNamesSource}): ${m.channelNames.join(', ')}
Samples: ${sum.samples.received} acquired / ${sum.samples.expected} expected / ${sum.samples.missing} missing
Recording quality score: ${sum.qualityScore.value} / 100  (${sum.qualityScore.formula})

FILES
${files.map((f) => '  ' + f).join('\n')}

CONVENTIONS
- All timestamps are UTC. *_utc_ms = milliseconds since 1970-01-01T00:00:00Z. ISO-8601 strings end in Z.
- Three clocks per sample: device time (timestamp_device_utc_ms: device start time of the packet + i/fs),
  receipt time (timestamp_receipt_utc_ms, phone clock) and monotonic_ms (phone monotonic clock, not wall time).
- device_sample_index counts samples from the first sample using device timestamps; gaps in it are missing samples.
- EEG values are microvolts (uV). Band power uV^2; PSD uV^2/Hz.
- Missing values: an EMPTY cell in CSV, "n/a" in TSV. Nothing is imputed, interpolated in the files, or zero-filled.
  (Short gaps are bridged only inside the analysis of a window, and such windows are flagged and excluded.)
- eeg_raw.csv: one row per RAW SAMPLE. eeg_features.csv: one row per PROCESSED 4-s WINDOW (row_type column).
- Artifacts are annotations. The source recording is never altered. level=detected vs level=suspected.
- events.tsv lists ACTUAL events as they happened (BIDS-style onset/duration in seconds from session start).
- Device-derived focus/calm are the manufacturer's metrics and are reported as received.

INTERPRETATION
EEG is a measurement of physiological activity at the scalp. Nothing in these files detects, scores or
confirms contact with any angel, spirit or entity. Z-scores compare this person's own signals with their own
baseline; they are not measures of spiritual achievement. Correlation is not causation.

See analysis_configuration.json and the Methodology sheet of the XLSX for every parameter.
`;
}

export async function buildResearchZip(store: FileStore, s: LoadedSession, sink: ByteSink, ctx: ExportContext = {}, summary?: SessionSummary) {
  const sum = summary ?? analyzeSession(s);
  const root = `LIBER-SAMEKH-${s.manifest.sessionId}/`;
  const z = new ZipStream(sink);
  const files = ['README.txt', 'session_metadata.json', 'eeg_raw.csv', 'eeg_features.csv', 'eeg_psd.csv', 'channels.tsv', 'events.tsv', 'artifacts.csv', 'signal_quality.csv',
    'accelerometer.csv', 'device_metrics.csv', 'baseline.json', 'analysis_configuration.json', 'astronomical_context.json', 'historical_context.json', 'session_summary.json', 'journal.json',
    ...(ctx.includeEdf ? ['eeg.edf'] : []), ...(ctx.includeBids ? ['bids/…'] : []), 'checksums.sha256'];
  await z.add(root + 'README.txt', readme(s, sum, files));
  await z.add(root + 'session_metadata.json', JSON.stringify(s.manifest, null, 1));
  await z.addStream(root + 'eeg_raw.csv', rawCsvChunks(store, s));
  await z.add(root + 'eeg_features.csv', toCsv(T.featureTable(s)));
  const df = s.manifest.samplingRate / s.manifest.analysis.welch.nfft;
  const nb = s.windows[0]?.spectrum.length ?? 0;
  await z.add(root + 'eeg_psd.csv', ['window_index', 'elapsed_seconds', 'phase', 'valid_window', ...Array.from({ length: nb }, (_, k) => `f_${(k * df).toFixed(2)}_hz`)].join(',') + '\n'
    + s.windows.map((w) => [w.windowIndex, w.elapsedCenter, w.phase, w.valid ? 1 : 0, ...w.spectrum.map((v) => (Number.isFinite(v) ? v.toPrecision(6) : ''))].join(',')).join('\n') + '\n');
  await z.add(root + 'channels.tsv', toTsv(T.channelsTable(s)));
  await z.add(root + 'events.tsv', toTsv(T.eventsTable(s)));
  await z.add(root + 'artifacts.csv', toCsv(T.artifactsTable(s)));
  for (const f of ['signal_quality.csv', 'accelerometer.csv', 'device_metrics.csv']) await z.add(root + f, (await store.readText(`sessions/${s.manifest.sessionId}/${f}`)) ?? '');
  await z.add(root + 'baseline.json', JSON.stringify(sum.baselines, null, 1));
  await z.add(root + 'analysis_configuration.json', JSON.stringify({ ...s.manifest.analysis, z: { formula: 'z=(log10(P)-mean)/max(sd,0.05)', minBaselineWindows: 10, sustained: { threshold: 2, minRunSec: 10 } }, referenceImplementation: 'reference/python in the source repository' }, null, 1));
  await z.add(root + 'astronomical_context.json', JSON.stringify(ctx.astronomy ?? { available: false, reason: 'not recorded' }, null, 1));
  await z.add(root + 'historical_context.json', JSON.stringify(ctx.historical ?? { textVersion: s.manifest.textVersion, sections: s.manifest.historicalSections }, null, 1));
  await z.add(root + 'session_summary.json', JSON.stringify(sum, null, 1));
  await z.add(root + 'journal.json', JSON.stringify(ctx.journal ?? [], null, 1));
  if (ctx.includeEdf || ctx.includeBids) {
    const samples = await loadAllSamples(store, s);
    const edf = writeEdf({ startUtcMs: Date.parse(s.manifest.startedUtc), fs: s.manifest.samplingRate, channelNames: s.manifest.channelNames, patientCode: 'X', recordingLabel: s.manifest.sessionId.slice(0, 8),
      samples, annotations: s.events.map((e) => ({ onset: Math.max(0, (e.device_sample_index ?? 0) / s.manifest.samplingRate), duration: e.duration_s, text: `${e.trial_type} ${e.value}`.slice(0, 80) })) });
    if (ctx.includeEdf) await z.add(root + 'eeg.edf', edf, false);
    if (ctx.includeBids) {
      const ses = s.manifest.sessionId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12), base = `${root}bids/sub-01/ses-${ses}/eeg/sub-01_ses-${ses}_task-${s.manifest.condition.replace(/_/g, '')}`;
      await z.add(`${root}bids/dataset_description.json`, JSON.stringify({ Name: 'Liber Samekh personal EEG', BIDSVersion: '1.9.0', DatasetType: 'raw', GeneratedBy: [{ Name: 'Liber Samekh', Version: APP_VERSION }] }, null, 1));
      await z.add(`${base}_eeg.edf`, edf, false);
      await z.add(`${base}_eeg.json`, JSON.stringify({ TaskName: s.manifest.condition, SamplingFrequency: s.manifest.samplingRate, EEGChannelCount: s.manifest.channelNames.length, EEGReference: 'device default (Crown)', PowerLineFrequency: s.manifest.lineHz,
        SoftwareFilters: s.manifest.stream === 'raw' ? { DeviceNotch: `${s.manifest.lineHz} Hz`, DeviceBandpass: '2-45 Hz Butterworth order 2' } : 'n/a', Manufacturer: 'Neurosity', ManufacturersModelName: s.manifest.device.model, RecordingDuration: s.manifest.durationSec, RecordingType: 'continuous', CapManufacturer: 'Neurosity' }, null, 1));
      await z.add(`${base}_channels.tsv`, toTsv(T.channelsTable(s)));
      await z.add(`${base}_events.tsv`, toTsv({ ...T.eventsTable(s), rows: s.events.map((e) => [((e.device_sample_index ?? 0) / s.manifest.samplingRate), e.duration_s, e.trial_type, e.value, e.phase, e.section, e.utc, e.monotonic_ms, e.device_sample_index, e.source]) }));
    }
  }
  const sums = z.checksums.map((c) => `${c.sha256}  ${c.path.slice(root.length)}`).join('\n') + '\n';
  await z.add(root + 'checksums.sha256', sums);
  await z.finish();
  return { summary: sum, checksums: z.checksums };
}

export async function buildXlsx(store: FileStore, s: LoadedSession, sink: ByteSink, ctx: ExportContext = {}, summary?: SessionSummary) {
  const sum = summary ?? analyzeSession(s);
  const limit = Math.min(ctx.maxXlsxRawRows ?? 200000, MAX_DATA_ROWS);
  const total = s.manifest.counts.samplesReceived;
  const astro: Table = { name: 'Astronomy', columns: ['field', 'value'], rows: flatten(ctx.astronomy ?? { available: false }) };
  const journal: Table = { name: 'Journal', columns: ['field', 'value'], rows: (ctx.journal ?? []).flatMap((j, i) => flatten(j, `entry${i + 1}`)) };
  const sheets: SheetSource[] = [
    tableSource(T.summaryTable(s, sum, { eeg_samples_sheet: total > limit ? `first ${limit} of ${total} samples (full data in research ZIP eeg_raw.csv)` : `all ${total} samples` })),
    { name: 'EEG Samples', columns: rawHeader(s), rows: rawRows(store, s, limit), note: total > limit ? `Truncated to ${limit} rows for spreadsheet size; complete recording is in the research ZIP.` : 'One row per raw sample.' },
    tableSource(T.featureTable(s)), tableSource(T.zTable(s)), tableSource(T.baselineTable(sum)), tableSource(T.phaseTable(sum)), tableSource(T.gammaTable(s, sum)),
    tableSource(T.qualityTable(s)), tableSource(T.channelStatsTable(s)), tableSource(T.artifactsTable(s)), tableSource(T.eventsTable(s)), tableSource(astro), tableSource(journal), tableSource(T.methodologyTable(s)),
  ];
  return writeXlsx(sheets, sink);
}

export function quickCsv(s: LoadedSession): string { analyzeSession(s); return toCsv(T.featureTable(s)); }

function flatten(o: unknown, prefix = ''): Cell[][] {
  if (o === null || typeof o !== 'object') return [[prefix || 'value', o as Cell]];
  return Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (v && typeof v === 'object' ? flatten(v, prefix ? `${prefix}.${k}` : k) : [[prefix ? `${prefix}.${k}` : k, Array.isArray(v) ? JSON.stringify(v) : (v as Cell)]]));
}
export { MemorySink };
