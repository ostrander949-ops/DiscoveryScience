import { describe, expect, it } from 'vitest';
import { PENTA, pentagramFrom, SYMBOLS, PATHS, SEPHIROTH, toSvg } from '../src/geometry/symbols';

const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
describe('Symbol geometry', () => {
  it('pentagram vertices form a regular pentagon on the unit circle', () => {
    for (const p of PENTA) expect(Math.hypot(p[0], p[1])).toBeCloseTo(1, 12);
    const edges = PENTA.map((p, i) => d(p, PENTA[(i + 1) % 5])); for (const e of edges) expect(e).toBeCloseTo(2 * Math.sin(Math.PI / 5), 12);
  });
  it('every single-stroke pentagram uses the five star lines exactly once', () => {
    const chord = 2 * Math.sin((2 * Math.PI) / 5);
    for (const [s, t] of [[1, 4], [0, 2], [4, 1], [0, 3]]) {
      const path = pentagramFrom(s, t); expect(path.length).toBe(6); expect(path[0]).toEqual(path[5]); expect(path[1]).toEqual(PENTA[t]);
      for (let i = 0; i < 5; i++) expect(d(path[i], path[i + 1])).toBeCloseTo(chord, 12);
    }
  });
  it('unicursal hexagram visits all six points in one closed line', () => {
    const u = SYMBOLS.find((s) => s.id === 'unicursal-hexagram')!; const segs = u.strokes.slice(1);
    expect(segs.length).toBe(6); for (let i = 0; i < 5; i++) expect(segs[i].points[1]).toEqual(segs[i + 1].points[0]);
    expect(segs[5].points[1]).toEqual(segs[0].points[0]);
    expect(new Set(segs.map((s) => s.points[0].map((v) => v.toFixed(6)).join())).size).toBe(6);
  });
  it('Tree of Life has 10 Sephiroth and 22 paths with Samekh between Tiphereth and Yesod', () => {
    expect(SEPHIROTH.length).toBe(10); expect(PATHS.length).toBe(22);
    expect(PATHS.find((p) => p[3] === 'Samekh')!.slice(1, 3)).toEqual([6, 9]);
  });
  it('every symbol has an explanation, sources and a classification; SVG renders', () => {
    for (const s of SYMBOLS) { expect(s.explanation.length).toBeGreaterThan(50); expect(s.sources.length).toBeGreaterThan(0); expect(['prescribed', 'referenced', 'supplementary']).toContain(s.cls); expect(toSvg(s)).toMatch(/^<svg[\s\S]*<\/svg>$/); }
    expect(SYMBOLS.find((s) => s.id === 'unicursal-hexagram')!.cls).toBe('supplementary');
  });
});
