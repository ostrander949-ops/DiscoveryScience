/**
 * Directional system of Liber Samekh, taken from the text itself (Point II):
 *   B Air - East (golden), C Fire - South (flame red), D Water - West (blue),
 *   E Earth - North (green flame); F Spirit - back on the Tiphereth square, facing
 *   Boleskine, will extended VERTICALLY UPWARD; G Spirit - signs repeated, passive
 *   invoking pentagram of Spirit; Gg - withdrawn into the body.
 * Circumambulation: "His direction is widdershins. He thus makes three curves, each
 * covering three-fourths of the circle." (II.B)  Widdershins from East through
 * North and West reaches South after 270 deg: E->S, S->W, W->N = three 3/4 curves.
 * "Sign of the Enterer on passing the Kiblah, or Direction of Boleskine." (II.B)
 * These quarter attributions come from Liber Samekh, not from a generic Golden Dawn table.
 */
export const BOLESKINE = { lat: 57.2338, lon: -4.4753 };
export const EARTH_R_KM = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
export const normDeg = (a: number) => ((a % 360) + 360) % 360;
export const signedDiff = (target: number, current: number) => ((normDeg(target) - normDeg(current) + 540) % 360) - 180;

/** Initial great-circle bearing (true north) from point 1 to point 2. */
export function initialBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = rad(lat1), p2 = rad(lat2), dl = rad(lon2 - lon1);
  return normDeg(deg(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))));
}
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * EARTH_R_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}
export function boleskineBearing(lat: number, lon: number) {
  const km = haversineKm(lat, lon, BOLESKINE.lat, BOLESKINE.lon);
  return { bearing: km < 0.05 ? null : initialBearing(lat, lon, BOLESKINE.lat, BOLESKINE.lon), km };
}
export const cardinal = (a: number) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(normDeg(a) / 22.5) % 16];

export interface Station { section: string; element: string; bearing: number | null; vertical?: 'up' | 'withdrawn'; colour: string; label: string; }
export const STATIONS: Station[] = [
  { section: 'I.B', element: 'Air', bearing: 90, colour: '#EACB70', label: 'East · Air · shaft of golden glory' },
  { section: 'I.C', element: 'Fire', bearing: 180, colour: '#C8402E', label: 'South · Fire · flame-red rays' },
  { section: 'I.D', element: 'Water', bearing: 270, colour: '#4C7FD0', label: 'West · Water · blue radiance' },
  { section: 'I.E', element: 'Earth', bearing: 0, colour: '#4FA36A', label: 'North · Earth · flowers of green flame' },
  { section: 'I.F', element: 'Spirit', bearing: null, vertical: 'up', colour: '#8064BC', label: 'Centre (Tiphereth square), facing Boleskine · will extended vertically upward' },
  { section: 'I.G', element: 'Spirit', bearing: null, vertical: 'withdrawn', colour: '#8064BC', label: 'Centre · passive invoking pentagram of Spirit' },
];

/** Points along a widdershins (counter-clockwise as seen from above) arc of `sweep` degrees from bearing `from`. */
export function widdershinsArc(from: number, sweep = 270, steps = 90): number[] {
  return Array.from({ length: steps + 1 }, (_, i) => normDeg(from - (sweep * i) / steps));
}
/** The three curves of II.B, as [from, to] bearings. Each is 270 deg widdershins. */
export const CIRCUMAMBULATION: [number, number][] = [[90, 180], [180, 270], [270, 0]];
