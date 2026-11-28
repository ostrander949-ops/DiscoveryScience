/** Lightweight canvas charts (no external library, works offline). */
export interface Series { label: string; values: (number | null)[]; colour: string; }
export const BAND_COLOURS: Record<string, string> = { delta: '#8064BC', theta: '#4C7FD0', alpha: '#4FA36A', beta: '#EACB70', gamma: '#C8402E', highGamma: '#ff8fa3' };

function setup(c: HTMLCanvasElement) {
  const dpr = Math.min(3, window.devicePixelRatio || 1), w = c.clientWidth || 300, h = c.clientHeight || 160;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h };
}
const axisText = (g: CanvasRenderingContext2D) => { g.fillStyle = '#a99d84'; g.font = '10px "IBM Plex Mono", monospace'; };

export function lineChart(c: HTMLCanvasElement, x: number[], series: Series[], opts: { yLabel?: string; log?: boolean; hLines?: number[]; shade?: { from: number; to: number; colour: string }[]; yMin?: number; yMax?: number } = {}) {
  const { g, w, h } = setup(c); const L = 40, R = 8, T = 8, B = 20;
  const tr = (v: number) => (opts.log ? Math.log10(Math.max(v, 1e-6)) : v);
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null && Number.isFinite(v)).map(tr);
  if (!all.length || !x.length) { axisText(g); g.fillText('no data', w / 2 - 20, h / 2); return; }
  let lo = opts.yMin ?? Math.min(...all), hi = opts.yMax ?? Math.max(...all); if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const x0 = x[0], x1 = x[x.length - 1] || x0 + 1;
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (w - L - R), Y = (v: number) => T + (1 - (tr(v) - lo) / (hi - lo)) * (h - T - B);
  for (const s of opts.shade ?? []) { g.fillStyle = s.colour; g.fillRect(X(s.from), T, X(s.to) - X(s.from), h - T - B); }
  g.strokeStyle = 'rgba(199,165,104,.18)'; g.lineWidth = 1; axisText(g);
  for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4, y = T + (1 - i / 4) * (h - T - B); g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke(); g.fillText(opts.log ? `1e${v.toFixed(1)}` : v.toPrecision(3), 2, y + 3); }
  g.fillText(`${x0.toFixed(0)}`, L, h - 6); g.fillText(`${x1.toFixed(0)}${opts.yLabel ? '' : ''}`, w - R - 30, h - 6);
  for (const hl of opts.hLines ?? []) { g.strokeStyle = 'rgba(232,217,187,.4)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(L, Y(opts.log ? 10 ** hl : hl)); g.lineTo(w - R, Y(opts.log ? 10 ** hl : hl)); g.stroke(); g.setLineDash([]); }
  for (const s of series) {
    g.strokeStyle = s.colour; g.lineWidth = 1.5; g.beginPath(); let pen = false;
    s.values.forEach((v, i) => { if (v === null || !Number.isFinite(v)) { pen = false; return; } const px = X(x[i]), py = Y(v); if (pen) g.lineTo(px, py); else g.moveTo(px, py); pen = true; });
    g.stroke();
  }
  let lx = L + 4; g.font = '10px Inter, sans-serif';
  for (const s of series) { g.fillStyle = s.colour; g.fillRect(lx, T + 2, 8, 8); g.fillStyle = '#E8D9BB'; g.fillText(s.label, lx + 11, T + 10); lx += g.measureText(s.label).width + 24; }
  if (opts.yLabel) { axisText(g); g.fillText(opts.yLabel, w - R - g.measureText(opts.yLabel).width, T + 10); }
}

/** Stacked multichannel trace (research view). */
export function traces(c: HTMLCanvasElement, data: Float64Array[] | number[][], names: string[], scaleUv = 100) {
  const { g, w, h } = setup(c); const n = data.length; if (!n) return; const rowH = h / n; axisText(g);
  data.forEach((ch, i) => {
    const mid = rowH * (i + 0.5); g.fillStyle = '#a99d84'; g.fillText(names[i] ?? '', 2, mid + 3);
    g.strokeStyle = i % 2 ? '#C7A568' : '#EACB70'; g.lineWidth = 1; g.beginPath();
    const len = ch.length; for (let k = 0; k < len; k++) { const v = ch[k]; const x = 34 + (k / len) * (w - 36), y = mid - (Number.isFinite(v) ? (v / scaleUv) * (rowH / 2) : 0); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  });
  g.fillText(`±${scaleUv} µV / row`, w - 90, h - 4);
}

export function spectrogram(c: HTMLCanvasElement, rows: number[][], df: number, maxHz = 45) {
  const { g, w, h } = setup(c); if (!rows.length) return;
  const bins = Math.min(rows[0].length, Math.floor(maxHz / df) + 1); const L = 30, B = 14;
  let lo = Infinity, hi = -Infinity; for (const r of rows) for (let k = 1; k < bins; k++) { const v = Math.log10(Math.max(r[k], 1e-6)); if (v < lo) lo = v; if (v > hi) hi = v; }
  const cw = (w - L) / rows.length, ch = (h - B) / bins;
  rows.forEach((r, i) => { for (let k = 0; k < bins; k++) { const t = (Math.log10(Math.max(r[k], 1e-6)) - lo) / (hi - lo || 1); g.fillStyle = viridis(t); g.fillRect(L + i * cw, h - B - (k + 1) * ch, Math.ceil(cw), Math.ceil(ch)); } });
  axisText(g); for (const f of [4, 8, 13, 30, 45]) if (f <= maxHz) g.fillText(String(f), 2, h - B - (f / df) * ch + 3);
  g.fillText('time →', w - 44, h - 2);
}
function viridis(t: number) {
  const s = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]]; const x = Math.max(0, Math.min(0.9999, t)) * 4, i = Math.floor(x), f = x - i;
  const a = s[i], b = s[i + 1]; return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(',')})`;
}
export function bars(c: HTMLCanvasElement, labels: string[], groups: { label: string; values: (number | null)[]; colour: string }[], log = false) {
  const { g, w, h } = setup(c); const L = 40, B = 22, T = 16;
  const all = groups.flatMap((x) => x.values).filter((v): v is number => v !== null && Number.isFinite(v) && (!log || v > 0)).map((v) => (log ? Math.log10(v) : v));
  if (!all.length) return; const lo = log ? Math.min(...all) - 0.2 : Math.min(0, ...all), hi = Math.max(...all) * (log ? 1 : 1.1) + (log ? 0.2 : 0);
  const gw = (w - L) / labels.length, bw = (gw * 0.8) / groups.length; axisText(g);
  labels.forEach((lab, i) => { g.fillStyle = '#a99d84'; g.fillText(lab, L + i * gw + 4, h - 6);
    groups.forEach((gr, j) => { const v = gr.values[i]; if (v === null || !Number.isFinite(v) || (log && v <= 0)) return; const tv = log ? Math.log10(v) : v; const y = T + (1 - (tv - lo) / (hi - lo)) * (h - T - B), y0 = T + (1 - (0 - lo) / (hi - lo)) * (h - T - B);
      g.fillStyle = gr.colour; g.fillRect(L + i * gw + j * bw + gw * 0.1, Math.min(y, log ? h - B : y0), bw - 2, Math.abs((log ? h - B : y0) - y)); }); });
  let lx = L; groups.forEach((gr) => { g.fillStyle = gr.colour; g.fillRect(lx, 2, 8, 8); g.fillStyle = '#E8D9BB'; g.font = '10px Inter'; g.fillText(gr.label, lx + 11, 10); lx += g.measureText(gr.label).width + 22; });
}
