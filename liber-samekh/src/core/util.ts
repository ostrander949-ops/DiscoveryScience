export const uuid = (): string =>
  (globalThis.crypto && 'randomUUID' in globalThis.crypto)
    ? globalThis.crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

/** Monotonic clock in milliseconds (performance.now in browsers and Node). */
export const monoNow = (): number => (globalThis.performance ? performance.now() : Date.now());

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const isFiniteNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function mean(a: ArrayLike<number>): number {
  let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : NaN;
}
/** Sample standard deviation (n-1). */
export function std(a: ArrayLike<number>): number {
  const n = a.length; if (n < 2) return NaN;
  const m = mean(a); let s = 0; for (let i = 0; i < n; i++) s += (a[i] - m) ** 2; return Math.sqrt(s / (n - 1));
}
export function median(a: number[]): number { return quantile(a, 0.5); }
/** Linear-interpolated quantile (numpy default "linear"). */
export function quantile(a: number[], q: number): number {
  const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return NaN;
  const pos = (v.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}
export const isoUtc = (ms: number) => new Date(ms).toISOString();
export const fmt = (x: number | null | undefined, d = 3): string =>
  x === null || x === undefined || !Number.isFinite(x) ? '' : Number(x.toFixed(d)).toString();
export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function hms(sec: number): string {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(r).padStart(2, '0')}`;
}
