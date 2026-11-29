import { describe, expect, it } from 'vitest';
import { buildRite, riteSeconds } from '../src/practice/rite';
import { TEXT, stripMarkers } from '../src/content/text';

const allText = JSON.stringify([TEXT.point_II, TEXT.point_III].map((p) => p.sections.map((s) => s.parts.map((x) => x.paragraphs.map(stripMarkers))))) ;
describe('Guided rite', () => {
  for (const pace of ['full', 'short'] as const) {
    const steps = buildRite(pace);
    it(`${pace}: walks every Point I section in order`, () => {
      expect(steps.filter((s) => s.kind === 'read').map((s) => s.passage)).toEqual(['A', 'Aa', 'B', 'C', 'D', 'E', 'F', 'Ff', 'G', 'Gg', 'H', 'J']);
    });
    it(`${pace}: every Crowley quote is verbatim from the text database`, () => {
      for (const s of steps) if (s.crowley) for (const part of s.crowley.text.split(' … ')) { expect(part.length).toBeGreaterThan(10); expect(allText.includes(JSON.stringify(part).slice(1, -1)), s.id).toBe(true); }
    });
    it(`${pace}: elements follow Point II orientation and widdershins circuit`, () => {
      const f = Object.fromEntries(steps.filter((s) => s.facing?.bearing != null).map((s) => [s.passage, s.facing!.bearing]));
      expect(f).toEqual({ B: 90, C: 180, D: 270, E: 0 });
      expect(steps.find((s) => s.id === 'read-C')!.turn).toMatch(/widdershins.*three-quarters.*South/);
      expect(steps.find((s) => s.id === 'read-F')!.facing!.boleskine).toBe(true);
    });
    it(`${pace}: neurofeedback only in contemplation; baselines precede the rite`, () => {
      for (const s of steps) if (s.feedback) expect(['section_contemplation', 'contemplation']).toContain(s.phase);
      expect(steps.findIndex((s) => s.phase === 'baseline_ec')).toBeLessThan(steps.findIndex((s) => s.phase === 'reading'));
    });
  }
  it('durations: full ~40 min, short ~25 min (reading at about a minute per section)', () => {
    expect(riteSeconds(buildRite('full')) / 60).toBeGreaterThan(30); expect(riteSeconds(buildRite('full')) / 60).toBeLessThan(45);
    expect(riteSeconds(buildRite('short')) / 60).toBeLessThan(30);
  });
});
