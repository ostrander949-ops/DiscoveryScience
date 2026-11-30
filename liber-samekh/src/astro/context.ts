import { Body, Equator, Horizon, Illumination, MoonPhase, Observer, SearchRiseSet, Ecliptic, GeoVector } from 'astronomy-engine';

/**
 * Optional astronomical CONTEXT (provenance: modern_digital_adaptation).
 * Liber Samekh prescribes no astrological timing; the planetary hour is shown only as
 * contextual information, and is never presented as a condition for the operation.
 * Planetary-hour algorithm reused from Discovery Science's Celestial Above
 * (src/interpretation.js, planetaryHourAt): unequal hours from local sunrise/sunset,
 * Chaldean order, day ruler from the weekday of the local sunrise.
 */
const CHALDEAN = ['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon'];
const WEEKDAY_RULER = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const BODIES: [string, Body][] = [['sun', Body.Sun], ['moon', Body.Moon], ['mercury', Body.Mercury], ['venus', Body.Venus], ['mars', Body.Mars], ['jupiter', Body.Jupiter], ['saturn', Body.Saturn]];
const norm = (a: number) => ((a % 360) + 360) % 360;

export interface PlanetaryHour { isDay: boolean; index: number; dayRuler: string; hourRuler: string; startMs: number; endMs: number; }
export function planetaryHourAt(obs: Observer, date: Date): PlanetaryHour | null {
  const from = new Date(+date - 48 * 3600000);
  let rise = SearchRiseSet(Body.Sun, obs, 1, from, 3)?.date, previous: Date | null = null;
  for (let i = 0; rise && rise <= date && i < 4; i++) { previous = rise; rise = SearchRiseSet(Body.Sun, obs, 1, new Date(+rise + 1000), 3)?.date; }
  if (!previous || !rise) return null; // polar day/night: no unequal hours
  const set = SearchRiseSet(Body.Sun, obs, -1, previous, 2)?.date;
  if (!set || set >= rise) return null;
  const isDay = date < set, start = isDay ? previous : set, end = isDay ? set : rise;
  const len = (+end - +start) / 12, index = Math.min(12, Math.floor((+date - +start) / len) + 1);
  const solarDate = new Date(+previous + obs.longitude * 240000);
  const day = WEEKDAY_RULER[solarDate.getUTCDay()];
  const hour = CHALDEAN[(CHALDEAN.indexOf(day) + (isDay ? 0 : 12) + index - 1) % 7];
  return { isDay, index, dayRuler: day, hourRuler: hour, startMs: +start + (index - 1) * len, endMs: +start + index * len };
}

export interface BodyPosition { body: string; azimuth: number; altitude: number; eclipticLon: number; sign: string; degree: number; }
export interface AstroContext {
  computedUtc: string; timezone: string; location: { lat: number; lon: number; source: string } | null;
  sunrise: string | null; sunset: string | null; bodies: BodyPosition[];
  moon: { phaseAngle: number; phaseName: string; illumination: number };
  planetaryHour: PlanetaryHour | null; provenance: string; note: string;
}
export function moonPhaseName(a: number) {
  const n = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
  return n[Math.round(norm(a) / 45) % 8];
}
export function astroContext(date: Date, loc: { lat: number; lon: number; source: string } | null): AstroContext {
  const phase = MoonPhase(date), illum = Illumination(Body.Moon, date).phase_fraction;
  const base = { computedUtc: date.toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, location: loc,
    moon: { phaseAngle: phase, phaseName: moonPhaseName(phase), illumination: illum }, provenance: 'modern_digital_adaptation',
    note: 'Contextual information only. Liber Samekh specifies no astronomical or astrological conditions for its performance.' };
  if (!loc) return { ...base, sunrise: null, sunset: null, planetaryHour: null,
    bodies: BODIES.map(([name, b]) => { const e = norm(Ecliptic(GeoVector(b, date, true)).elon); return { body: name, azimuth: NaN, altitude: NaN, eclipticLon: e, sign: SIGNS[Math.floor(e / 30)], degree: e % 30 }; }) };
  const obs = new Observer(loc.lat, loc.lon, 0);
  const dayStart = new Date(date); dayStart.setHours(0, 0, 0, 0);
  const rise = SearchRiseSet(Body.Sun, obs, 1, dayStart, 1)?.date ?? null, set = SearchRiseSet(Body.Sun, obs, -1, dayStart, 1)?.date ?? null;
  return { ...base, sunrise: rise?.toISOString() ?? null, sunset: set?.toISOString() ?? null, planetaryHour: planetaryHourAt(obs, date),
    bodies: BODIES.map(([name, b]) => {
      const eq = Equator(b, date, obs, true, true), h = Horizon(date, obs, eq.ra, eq.dec, 'normal'), e = norm(Ecliptic(GeoVector(b, date, true)).elon);
      return { body: name, azimuth: norm(h.azimuth), altitude: h.altitude, eclipticLon: e, sign: SIGNS[Math.floor(e / 30)], degree: e % 30 };
    }) };
}
