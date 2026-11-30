import { describe, expect, it } from 'vitest';
import { boleskineBearing, CIRCUMAMBULATION, initialBearing, haversineKm, normDeg, signedDiff, widdershinsArc } from '../src/compass/geo';
import { astroContext, moonPhaseName, planetaryHourAt } from '../src/astro/context';
import { Observer } from 'astronomy-engine';

describe('Compass and directional engine', () => {
  it('great-circle bearings match independent reference values', () => {
    expect(initialBearing(0, 0, 0, 10)).toBeCloseTo(90, 9); expect(initialBearing(0, 0, 10, 0)).toBeCloseTo(0, 9);
    // London -> New York initial bearing is about 288.3 deg; distance about 5570 km
    expect(initialBearing(51.5074, -0.1278, 40.7128, -74.006)).toBeCloseTo(288.3, 0);
    expect(haversineKm(51.5074, -0.1278, 40.7128, -74.006)).toBeCloseTo(5570, -1);
  });
  it('Boleskine lies roughly north-north-west of London and is undefined at Boleskine itself', () => {
    const b = boleskineBearing(51.5074, -0.1278); expect(b.bearing!).toBeGreaterThan(330); expect(b.bearing!).toBeLessThan(350); expect(b.km).toBeGreaterThan(650); expect(b.km).toBeLessThan(750);
    expect(boleskineBearing(57.2338, -4.4753).bearing).toBeNull();
  });
  it('widdershins curves of three-quarters run East->South->West->North (Point II, B)', () => {
    for (const [from, to] of CIRCUMAMBULATION) { const arc = widdershinsArc(from); expect(arc.at(-1)).toBeCloseTo(to, 9); expect(normDeg(arc[0] - arc[1])).toBeCloseTo(3, 9); }
  });
  it('signed angle difference wraps correctly', () => { expect(signedDiff(10, 350)).toBe(20); expect(signedDiff(350, 10)).toBe(-20); expect(signedDiff(180, 0)).toBe(-180); });
});

describe('Astronomical context', () => {
  it('unequal planetary hours: Sunday noon in London is a day hour of a Sun day', () => {
    const ph = planetaryHourAt(new Observer(51.5074, -0.1278, 0), new Date(Date.UTC(2026, 5, 21, 11, 0)))!; // Sunday 21 June 2026
    expect(ph.isDay).toBe(true); expect(ph.dayRuler).toBe('sun'); expect(ph.index).toBeGreaterThanOrEqual(6); expect(ph.index).toBeLessThanOrEqual(8);
    expect(ph.endMs - ph.startMs).toBeGreaterThan(80 * 60000); // summer day hours are long (~83 min)
  });
  it('first day hour is ruled by the day ruler', () => {
    const obs = new Observer(40.7128, -74.006, 0); const d = new Date(Date.UTC(2026, 10, 30, 12, 0)); // Monday 30 Nov 2026
    const ph = planetaryHourAt(obs, d)!; const first = planetaryHourAt(obs, new Date(ph.startMs - (ph.index - 1) * (ph.endMs - ph.startMs) + 60000))!;
    expect(first.index).toBe(1); expect(first.hourRuler).toBe(first.dayRuler); expect(first.dayRuler).toBe('moon');
  });
  it('sun altitude is plausible and moon phases are named', () => {
    const a = astroContext(new Date(Date.UTC(2026, 5, 21, 12, 0)), { lat: 51.5, lon: 0, source: 'test' });
    const sun = a.bodies.find((b) => b.body === 'sun')!; expect(sun.altitude).toBeGreaterThan(60); expect(sun.altitude).toBeLessThan(63); expect(sun.sign).toBe('Cancer') // solstice 2026-06-21 08:24 UTC;
    expect(moonPhaseName(0)).toBe('New Moon'); expect(moonPhaseName(180)).toBe('Full Moon'); expect(a.note).toContain('specifies no astronomical');
  });
});
