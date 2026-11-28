import { describe, expect, it } from 'vitest';
import { createHash, webcrypto } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { recordProtocol } from './helpers';
import { loadSession, analyzeSession } from '../src/session/analysis';
import { buildResearchZip, buildXlsx, quickCsv, MemorySink } from '../src/export/bundle';
import { sha256Hex } from '../src/export/sha256';
import { encryptBytes, decryptBytes } from '../src/export/crypto';

if (!(globalThis as any).crypto?.subtle) (globalThis as any).crypto = webcrypto;
const OUT = mkdtempSync(join(tmpdir(), 'ls-export-'));

describe('SHA-256', () => {
  it('matches node:crypto for many lengths and chunkings', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 1000, 100000]) {
      const d = new Uint8Array(n).map((_, i) => (i * 31 + 7) & 255);
      expect(sha256Hex(d)).toBe(createHash('sha256').update(d).digest('hex'));
    }
  });
});

describe('Exports', async () => {
  const { store, manifest } = await recordProtocol('brief10', 0.3, 11);
  const s = (await loadSession(store, manifest.sessionId))!;
  const sum = analyzeSession(s);

  it('quick CSV: one row per processed window with the required columns, and no fabricated values', () => {
    const csv = quickCsv(s).trim().split('\n'); const head = csv[0].split(',');
    for (const c of ['session_id', 'timestamp_utc', 'elapsed_seconds', 'phase', 'historical_section', 'delta_absolute', 'theta_absolute', 'alpha_absolute', 'beta_absolute', 'gamma_absolute',
      'delta_relative', 'theta_relative', 'alpha_relative', 'beta_relative', 'gamma_relative', 'alpha_z', 'theta_z', 'beta_z', 'gamma_z', 'focus', 'calm', 'signal_quality', 'artifact_flag', 'valid_window', 'row_type'])
      expect(head).toContain(c);
    expect(csv.length - 1).toBe(s.windows.length);
    const row = csv[1].split(','); expect(row[head.indexOf('row_type')]).toBe('processed_window');
    expect(row[head.indexOf('focus')]).toBe(''); // the manual test provider emits no focus metric -> empty, not 0
    writeFileSync(join(OUT, 'features.csv'), csv.join('\n'));
  });

  it('research ZIP contains every required file and valid checksums', async () => {
    const sink = new MemorySink();
    await buildResearchZip(store, s, sink, { includeEdf: true, includeBids: true, journal: [{ note: 'test' }] }, sum);
    const bytes = sink.bytes(); writeFileSync(join(OUT, "bundle.zip"), bytes);
    const ref = execFileSync("python3", ["-I", "reference/python/run_reference_checks.py", join(OUT, "bundle.zip")]).toString(); expect(ref).toContain("ALL CHECKS PASSED");
    const files = unzipSync(bytes); const root = `LIBER-SAMEKH-${manifest.sessionId}/`;
    for (const f of ['README.txt', 'session_metadata.json', 'eeg_raw.csv', 'eeg_features.csv', 'channels.tsv', 'events.tsv', 'artifacts.csv', 'signal_quality.csv', 'accelerometer.csv',
      'baseline.json', 'analysis_configuration.json', 'astronomical_context.json', 'historical_context.json', 'session_summary.json', 'journal.json', 'checksums.sha256', 'eeg.edf'])
      expect(files[root + f], f).toBeDefined();
    const sums = strFromU8(files[root + 'checksums.sha256']).trim().split('\n');
    expect(sums.length).toBeGreaterThan(15);
    for (const l of sums) { const [h, p] = l.split('  '); expect(createHash('sha256').update(files[root + p]).digest('hex'), p).toBe(h); }
    const raw = strFromU8(files[root + 'eeg_raw.csv']).trim().split('\n');
    expect(raw.length - 1).toBe(manifest.counts.samplesReceived);
    expect(strFromU8(files[root + 'README.txt'])).toContain('SIMULATED');
  });

  it('XLSX opens in openpyxl with all 14 worksheets', async () => {
    const sink = new MemorySink(); const rep = await buildXlsx(store, s, sink, { maxXlsxRawRows: 5000 }, sum);
    expect(rep.find((r) => r.sheet === 'EEG Samples')!.rows).toBe(5000);
    const p = join(OUT, 'book.xlsx'); writeFileSync(p, sink.bytes());
    const out = execFileSync('python3', ['-I', '-c', 'import openpyxl,sys;wb=openpyxl.load_workbook(sys.argv[1],read_only=True);print("|".join(wb.sheetnames));print(wb["EEG Samples"].max_row)', p]).toString().trim().split('\n');
    expect(out[0].split('|')).toEqual(['Summary', 'EEG Samples', 'Band Power', 'Z-Scores', 'Baseline', 'Phase Comparison', 'Gamma Analysis', 'Signal Quality', 'Channel Statistics', 'Artifacts', 'Events', 'Astronomy', 'Journal', 'Methodology']);
  });

  it('EDF header is well formed', async () => {
    const sink = new MemorySink(); await buildResearchZip(store, s, sink, { includeEdf: true }, sum);
    const edf = unzipSync(sink.bytes())[`LIBER-SAMEKH-${manifest.sessionId}/eeg.edf`];
    const h = strFromU8(edf.subarray(0, 256));
    expect(h.slice(0, 8).trim()).toBe('0'); expect(h.slice(192, 197)).toBe('EDF+C');
    const hb = Number(h.slice(184, 192)), nrec = Number(h.slice(236, 244)), ns = Number(h.slice(252, 256));
    expect(ns).toBe(9); expect(hb).toBe(256 * 10);
    expect(nrec).toBeGreaterThanOrEqual(Math.floor(manifest.durationSec));
  });

  it('encrypted export round-trips', async () => {
    const d = new TextEncoder().encode('private data'); const e = await encryptBytes(d, 'correct horse', 1000);
    expect(new TextDecoder().decode(await decryptBytes(e, 'correct horse', 1000))).toBe('private data');
    await expect(decryptBytes(e, 'wrong password', 1000)).rejects.toThrow();
  });

  it('reported statistics are reproducible from the exported feature file', () => {
    const csv = quickCsv(s).trim().split('\n'); const head = csv[0].split(','); const rows = csv.slice(1).map((r) => r.split(','));
    const valid = rows.filter((r) => r[head.indexOf('valid_window')] === '1');
    const a = valid.map((r) => Number(r[head.indexOf('alpha_absolute')]));
    const meanA = a.reduce((x, y) => x + y, 0) / a.length;
    expect(meanA).toBeCloseTo(sum.bands.alpha!.absMean!, 3);
    const z = valid.map((r) => r[head.indexOf('alpha_z')]).filter((v) => v !== '').map(Number);
    expect(Math.max(...z)).toBeCloseTo(sum.bands.alpha!.z.max!, 4);
  });
});
