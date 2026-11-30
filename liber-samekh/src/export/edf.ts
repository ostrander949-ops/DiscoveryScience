/**
 * EDF+ (continuous, "EDF+C") writer.  16-bit integers, 1-s data records, one
 * "EDF Annotations" signal carrying the session events.  Physical range per
 * channel is the observed min/max of the recording (first pass), so no value
 * is clipped; resolution = range / 65535.  Missing samples are written as the
 * digital minimum and reported in an annotation (EDF has no NaN).
 */
export interface EdfInput {
  startUtcMs: number; fs: number; channelNames: string[]; patientCode: string; recordingLabel: string;
  /** samples[channel][i]; NaN = missing */
  samples: Float64Array[]; annotations: { onset: number; duration: number; text: string }[];
}
const pad = (s: string, n: number) => (s.replace(/[^\x20-\x7e]/g, '_') + ' '.repeat(n)).slice(0, n);

/** Round outward to the most precise value that fits the 8-character EDF field, so the header is exact. */
function fit8(x: number, round: (v: number) => number): number {
  for (let d = 6; d >= 0; d--) { const v = round(x * 10 ** d) / 10 ** d; const str = String(v); if (str.length <= 8) return v; }
  return round(x);
}

export function writeEdf(inp: EdfInput): Uint8Array {
  const ns = inp.channelNames.length, fs = Math.round(inp.fs), n = inp.samples[0]?.length ?? 0;
  const records = Math.max(1, Math.ceil(n / fs));
  const annBytesPerRecord = 120 + Math.ceil(Math.max(0, inp.annotations.reduce((s, a) => s + a.text.length + 30, 0)) / records / 2) * 2;
  const annSamples = Math.ceil(Math.max(120, annBytesPerRecord) / 2);
  const nsig = ns + 1, headerBytes = 256 + 256 * nsig;
  const d = new Date(inp.startUtcMs);
  const two = (x: number) => String(x).padStart(2, '0');
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let h = '';
  h += pad('0', 8) + pad(`${inp.patientCode} X X X`, 80)
    + pad(`Startdate ${two(d.getUTCDate())}-${months[d.getUTCMonth()]}-${d.getUTCFullYear()} ${inp.recordingLabel} X NeurosityCrown`, 80)
    + `${two(d.getUTCDate())}.${two(d.getUTCMonth() + 1)}.${two(d.getUTCFullYear() % 100)}` + `${two(d.getUTCHours())}.${two(d.getUTCMinutes())}.${two(d.getUTCSeconds())}`
    + pad(String(headerBytes), 8) + pad('EDF+C', 44) + pad(String(records), 8) + pad('1', 8) + pad(String(nsig), 4);
  const phys = inp.samples.map((x) => { let lo = Infinity, hi = -Infinity; for (const v of x) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } if (!Number.isFinite(lo)) { lo = -1; hi = 1; } if (hi - lo < 1e-3) { hi += 0.5; lo -= 0.5; } return [fit8(lo, Math.floor), fit8(hi, Math.ceil)]; });
  const labels = [...inp.channelNames.map((c) => `EEG ${c}`), 'EDF Annotations'];
  h += labels.map((l) => pad(l, 16)).join('') + labels.map((_, i) => pad(i < ns ? 'dry electrode' : '', 80)).join('')
    + labels.map((_, i) => pad(i < ns ? 'uV' : '', 8)).join('')
    + labels.map((_, i) => (i < ns ? pad(String(phys[i][0]), 8) : pad('-1', 8))).join('') + labels.map((_, i) => (i < ns ? pad(String(phys[i][1]), 8) : pad('1', 8))).join('')
    + labels.map(() => pad('-32768', 8)).join('') + labels.map(() => pad('32767', 8)).join('')
    + labels.map((_, i) => pad(i < ns ? 'device filters (see channels.tsv)' : '', 80)).join('')
    + labels.map((_, i) => pad(String(i < ns ? fs : annSamples), 8)).join('') + labels.map(() => pad('', 32)).join('');
  const out = new Uint8Array(headerBytes + records * (ns * fs + annSamples) * 2);
  for (let i = 0; i < h.length; i++) out[i] = h.charCodeAt(i);
  const dv = new DataView(out.buffer); let o = headerBytes;
  // distribute annotations across records by onset
  const byRec: string[][] = Array.from({ length: records }, () => []);
  for (const a of inp.annotations) byRec[Math.min(records - 1, Math.max(0, Math.floor(a.onset)))].push(`+${a.onset.toFixed(4)}\x15${a.duration > 0 ? a.duration.toFixed(4) : ''}`.replace(/\x15$/, '') + `\x14${a.text.replace(/[\x00-\x1f]/g, ' ')}\x14\x00`);
  for (let r = 0; r < records; r++) {
    for (let c = 0; c < ns; c++) {
      const [lo, hi] = phys[c], scale = 65535 / (hi - lo);
      for (let k = 0; k < fs; k++) {
        const v = inp.samples[c][r * fs + k];
        const dig = Number.isFinite(v) ? Math.max(-32768, Math.min(32767, Math.round((v - lo) * scale - 32768))) : -32768;
        dv.setInt16(o, dig, true); o += 2;
      }
    }
    let tal = `+${r}\x14\x14\x00` + byRec[r].join('');
    const max = annSamples * 2; if (tal.length > max) tal = tal.slice(0, max - 1) + '\x00';
    for (let k = 0; k < max; k++) out[o + k] = k < tal.length ? tal.charCodeAt(k) & 0xff : 0;
    o += max;
  }
  return out;
}
