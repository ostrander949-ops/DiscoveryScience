/**
 * Mathematically constructed ceremonial figures.  Every coordinate is computed;
 * nothing is traced from an image and no sigil is invented.  Unit: a circle of
 * radius 1 centred on the origin, y pointing DOWN (SVG convention).
 */
export type Pt = [number, number];
export interface Stroke { points: Pt[]; closed?: boolean; colour?: string; width?: number; label?: string; dashed?: boolean; }
export interface Label { at: Pt; text: string; colour?: string; size?: number; }
export type SymbolClass = 'prescribed' | 'referenced' | 'supplementary';
export interface SymbolDef {
  id: string; title: string; cls: SymbolClass; clsLabel: string;
  explanation: string; sources: string[]; strokes: Stroke[]; labels: Label[];
  /** Ordered construction (for the animated drawing): indexes into strokes. */
  order: number[]; unresolved?: string; colourNote?: string;
}

const CLS: Record<SymbolClass, string> = {
  prescribed: 'Prescribed in Liber Samekh (Point II)',
  referenced: 'Referred to by Liber Samekh, drawn from the cited supplementary work',
  supplementary: 'Supplementary Thelemic symbol — not prescribed by Liber Samekh',
};
export const polar = (r: number, bearingDeg: number): Pt => [r * Math.sin((bearingDeg * Math.PI) / 180), -r * Math.cos((bearingDeg * Math.PI) / 180)];
export const circle = (r = 1, n = 180, c: Pt = [0, 0]): Pt[] => Array.from({ length: n }, (_, i) => { const p = polar(r, (360 * i) / n); return [p[0] + c[0], p[1] + c[1]] as Pt; });

/** Pentagram vertices: 0 top, then clockwise: 1 upper-right, 2 lower-right, 3 lower-left, 4 upper-left. */
export const PENTA: Pt[] = [0, 72, 144, 216, 288].map((a) => polar(1, a));
/** Point attributions used by Liber O / the Golden Dawn (Spirit at top). */
export const PENTA_ATTR = ['Spirit', 'Water', 'Fire', 'Earth', 'Air'];
const STAR = [0, 2, 4, 1, 3, 0]; // the five lines of the star, in drawing sequence starting from the top

/** A pentagram drawn as a single continuous stroke beginning at vertex `start` and travelling toward `toward`. */
export function pentagramFrom(start: number, toward: number): Pt[] {
  const seq: number[] = [start];
  const step = (toward - start + 5) % 5 === 2 ? 2 : 3; // star lines join vertices two apart
  for (let i = 0; i < 5; i++) seq.push((seq[seq.length - 1] + step) % 5);
  return seq.map((i) => PENTA[i]);
}
const pentaLabels = (): Label[] => PENTA.map((p, i) => ({ at: [p[0] * 1.2, p[1] * 1.2 + 0.04] as Pt, text: PENTA_ATTR[i], size: 0.11 }));

/** Invoking elemental pentagrams, Golden Dawn convention (first stroke ends at the element's point). */
const INVOKING: Record<string, [number, number]> = { Air: [1, 4], Fire: [0, 2], Water: [4, 1], Earth: [0, 3] };
const ELEM_COLOUR: Record<string, string> = { Air: '#EACB70', Fire: '#C8402E', Water: '#4C7FD0', Earth: '#4FA36A' };
const QUARTER: Record<string, string> = { Air: 'B · East', Fire: 'C · South', Water: 'D · West', Earth: 'E · North' };

function elementalPentagram(el: string): SymbolDef {
  const [s, t] = INVOKING[el];
  const path = pentagramFrom(s, t);
  const strokes: Stroke[] = [{ points: circle(1.08), closed: true, width: 0.006, colour: '#C7A568', dashed: true },
    { points: circle(0.05, 32, path[0]), closed: true, colour: '#E8D9BB', width: 0.012, label: 'start' },
    ...path.slice(0, -1).map((p, i): Stroke => ({ points: [p, path[i + 1]], colour: ELEM_COLOUR[el], width: 0.03, label: i === 0 ? 'begin' : undefined }))];
  return {
    id: `pentagram-${el.toLowerCase()}`, title: `Invoking pentagram of ${el} (Section ${QUARTER[el]})`, cls: 'referenced', clsLabel: CLS.referenced,
    explanation: `Point II, B says the Adept makes "the appropriate pentagrams, sigils, and signs" at each quarter, and that Section ${QUARTER[el].split(' ')[0]} invokes ${el} in the ${QUARTER[el].split('· ')[1]}. Liber Samekh does not itself draw the figure. The stroke order shown is the Golden Dawn convention used in Crowley's Liber O: the first stroke runs toward the ${el} point (${PENTA_ATTR[t]}) from the ${PENTA_ATTR[s]} point. The colour is the one Liber Samekh gives for the quarter's light (${el === 'Air' ? 'golden glory' : el === 'Fire' ? 'flame red' : el === 'Water' ? 'blue radiance' : 'green flame'}).`,
    sources: ['SRC-DCCC (II.B–E)', 'SRC-LIBER-O', 'SRC-EQUINOX-I-2'], strokes, labels: pentaLabels(), order: strokes.map((_, i) => i),
    unresolved: 'Stroke order to be collated against the pentagram plates in The Equinox I(2) (V-4).',
  };
}

function spiritPentagram(kind: 'active' | 'passive'): SymbolDef {
  const strokes: Stroke[] = [{ points: circle(1.08), closed: true, width: 0.006, colour: '#C7A568', dashed: true },
    { points: STAR.map((i) => PENTA[i]), colour: '#8064BC', width: 0.03 }];
  return {
    id: `pentagram-spirit-${kind}`, title: `${kind === 'active' ? 'Active' : 'Passive'} invoking pentagram of Spirit (Section ${kind === 'active' ? 'F' : 'G'})`,
    cls: 'prescribed', clsLabel: CLS.prescribed,
    explanation: kind === 'active'
      ? 'Point II, F: the Adept returns to the Tiphereth square, "invokes spirit, facing toward Boleskine, by the active Pentagrams, the sigil called the Mark of the Beast, and the Signs of L.V.X."'
      : 'Point II, G: "He now repeats the signs as before, save that he makes the Passive Invoking Pentagram of Spirit."',
    sources: ['SRC-DCCC (II.F, II.G)', 'SRC-LIBER-O', 'SRC-EQUINOX-I-2'], strokes, labels: pentaLabels(), order: [0, 1],
    unresolved: 'The text names the figure but gives no stroke order. The Spirit pentagram stroke orders have not been verified against a primary plate in this build, so the figure is shown without a prescribed direction (V-4).',
  };
}

const unicursal = (): SymbolDef => {
  const v = [0, 60, 120, 180, 240, 300].map((a) => polar(1, a)); // 0 top,1 UR,2 LR,3 bottom,4 LL,5 UL
  const path = [0, 2, 5, 3, 1, 4, 0].map((i) => v[i]);
  const strokes: Stroke[] = [{ points: circle(1), closed: true, width: 0.006, colour: '#C7A568', dashed: true },
    ...path.slice(0, -1).map((p, i): Stroke => ({ points: [p, path[i + 1]], colour: '#EACB70', width: 0.03 }))];
  return { id: 'unicursal-hexagram', title: 'Unicursal hexagram', cls: 'supplementary', clsLabel: CLS.supplementary,
    explanation: 'A six-pointed figure drawn in one continuous line, adopted by Crowley as a Thelemic emblem (often shown with a five-petalled rose at the centre, omitted here). It is NOT prescribed by Liber Samekh, although the Point I glosses of PUR and FF speak of "the Sixfold Star".',
    sources: ['SRC-DCCC (I.G glosses: "Sixfold Star")'], strokes, labels: [], order: strokes.map((_, i) => i) };
};
const hexagram = (): SymbolDef => {
  const up = [0, 120, 240].map((a) => polar(1, a)), down = [60, 180, 300].map((a) => polar(1, a));
  const strokes: Stroke[] = [{ points: up, closed: true, colour: '#C8402E', width: 0.025 }, { points: down, closed: true, colour: '#4C7FD0', width: 0.025 }];
  return { id: 'hexagram', title: 'Hexagram — "the Sixfold Star"', cls: 'referenced', clsLabel: CLS.referenced,
    explanation: 'Two interlaced triangles. Point I, G glosses PUR as "Thou Sixfold Star initiator compassed about with Force and Fire!" and FF as "Mine Angel! Mine initiator! Thou one with me - the Sixfold Star!". The text gives no construction; this is the plain geometric figure.',
    sources: ['SRC-DCCC (I.G)'], strokes, labels: [], order: [0, 1] };
};

/** Tree of Life (Golden Dawn / Kircher arrangement, as tabulated in Liber 777). */
export const SEPHIROTH: { n: number; name: string; at: Pt }[] = [
  { n: 1, name: 'Kether', at: [0, -1] }, { n: 2, name: 'Chokmah', at: [0.5, -0.75] }, { n: 3, name: 'Binah', at: [-0.5, -0.75] },
  { n: 4, name: 'Chesed', at: [0.5, -0.3] }, { n: 5, name: 'Geburah', at: [-0.5, -0.3] }, { n: 6, name: 'Tiphereth', at: [0, -0.05] },
  { n: 7, name: 'Netzach', at: [0.5, 0.4] }, { n: 8, name: 'Hod', at: [-0.5, 0.4] }, { n: 9, name: 'Yesod', at: [0, 0.65] }, { n: 10, name: 'Malkuth', at: [0, 1.05] },
];
export const PATHS: [number, number, number, string][] = [
  [11, 1, 2, 'Aleph'], [12, 1, 3, 'Beth'], [13, 1, 6, 'Gimel'], [14, 2, 3, 'Daleth'], [15, 2, 6, 'He'], [16, 2, 4, 'Vau'], [17, 3, 6, 'Zain'], [18, 3, 5, 'Cheth'],
  [19, 4, 5, 'Teth'], [20, 4, 6, 'Yod'], [21, 4, 7, 'Kaph'], [22, 5, 6, 'Lamed'], [23, 5, 8, 'Mem'], [24, 6, 7, 'Nun'], [25, 6, 9, 'Samekh'], [26, 6, 8, 'Ayin'],
  [27, 7, 8, 'Peh'], [28, 7, 9, 'Tzaddi'], [29, 7, 10, 'Qoph'], [30, 8, 9, 'Resh'], [31, 8, 10, 'Shin'], [32, 9, 10, 'Tau']];
const tree = (): SymbolDef => {
  const at = (n: number) => SEPHIROTH[n - 1].at;
  const strokes: Stroke[] = [
    ...PATHS.map(([num, a, b, letter]): Stroke => ({ points: [at(a), at(b)], colour: letter === 'Samekh' ? '#EACB70' : '#8a7550', width: letter === 'Samekh' ? 0.022 : 0.01, label: `${num} ${letter}` })),
    ...SEPHIROTH.map((s): Stroke => ({ points: circle(0.085, 48, s.at), closed: true, colour: s.name === 'Tiphereth' ? '#EACB70' : '#C7A568', width: 0.014 })),
  ];
  return { id: 'tree-of-life', title: 'The Tree of Life', cls: 'supplementary', clsLabel: CLS.supplementary,
    explanation: 'Ten Sephiroth and twenty-two paths in the Golden Dawn arrangement tabulated in Liber 777. Liber Samekh refers to it repeatedly (the Adept stands on "the square of Tiphereth"; the Angel "appeareth in Tiphereth ... inspired from Kether ... through the Path of the High Priestess"). The path of Samekh (25, Tiphereth–Yesod) is highlighted because it gives the ritual its name; the text itself does not explain the title, so any connection beyond the letter is a later interpretation.',
    sources: ['SRC-777', 'SRC-DCCC (II.A, II.F, III)'], strokes, labels: SEPHIROTH.map((s) => ({ at: [s.at[0], s.at[1] + 0.15] as Pt, text: s.name, size: 0.055 })), order: strokes.map((_, i) => i) };
};

/** The circle of the operation as Point II describes it (schematic, modern visual). */
const chamber = (): SymbolDef => {
  const q = [['E', 90, '#EACB70', 'Air'], ['S', 180, '#C8402E', 'Fire'], ['W', 270, '#4C7FD0', 'Water'], ['N', 0, '#4FA36A', 'Earth']] as const;
  const arcs: Stroke[] = [[90, 180], [180, 270], [270, 0]].map(([a], i) => ({ points: Array.from({ length: 91 }, (_, k) => polar(0.72 - i * 0.05, a - (270 * k) / 90)), colour: '#C7A568', width: 0.008, dashed: true, label: `curve ${i + 1}` }));
  const strokes: Stroke[] = [{ points: circle(1), closed: true, colour: '#C7A568', width: 0.02 }, { points: circle(0.93), closed: true, colour: '#C7A568', width: 0.006 },
    { points: [[-0.06, -0.06], [0.06, -0.06], [0.06, 0.06], [-0.06, 0.06]], closed: true, colour: '#EACB70', width: 0.012, label: 'Tiphereth square' },
    ...q.map(([, b, c]): Stroke => ({ points: [polar(0.12, b), polar(0.9, b)], colour: c, width: 0.018 })), ...arcs];
  return { id: 'circle-of-the-rite', title: 'The circle and its quarters (schematic)', cls: 'prescribed', clsLabel: CLS.prescribed,
    explanation: 'A schematic of what Point II states: the Adept stands "in this circle on the square of Tiphereth"; Air is invoked in the East, Fire in the South, Water in the West, Earth in the North; the circuit is widdershins in three curves of three-quarters of the circle each (East to South, South to West, West to North); Spirit is invoked back at the centre facing Boleskine, with the will extended vertically upward. The full circle design of Book 4, Part II (an inverted Tau of ten squares within a triangle) is not reproduced because it has not been collated from a primary plate.',
    sources: ['SRC-DCCC (II.A, II.B–F)', 'SRC-BOOK4'], strokes, labels: q.map(([d, b, c, el]) => ({ at: polar(1.12, b), text: `${d} · ${el}`, colour: c, size: 0.07 })), order: strokes.map((_, i) => i),
    unresolved: 'Book 4, Part II circle design (Tau of ten squares) not yet drawn (V-5).' };
};

export const SYMBOLS: SymbolDef[] = [chamber(), elementalPentagram('Air'), elementalPentagram('Fire'), elementalPentagram('Water'), elementalPentagram('Earth'),
  spiritPentagram('active'), spiritPentagram('passive'), hexagram(), unicursal(), tree()];

export const NOT_DRAWN = [
  { title: 'The Mark of the Beast (Section F)', reason: 'Named in Point II, F. Its form is described only in later editorial notes and has not been verified against a primary plate, so no figure is drawn rather than risk an inaccurate sigil.' },
  { title: 'Sigils "outside the square" of Equinox I(7) Plate X (Sections B–E)', reason: 'The plate has not been located in a verified scan.' },
  { title: 'Sign of the Enterer; Signs of L.V.X.', reason: 'These are bodily gestures (Equinox I(2), "The Signs of the Grades"); the app describes them in words in the reader and does not illustrate them.' },
];

/** Render to an SVG string (used on screen and for high-resolution export). */
export function toSvg(s: SymbolDef, opts: { size?: number; progress?: number; labels?: boolean; colour?: boolean; bg?: string } = {}): string {
  const size = opts.size ?? 1000, prog = opts.progress ?? 1, n = s.order.length, shown = Math.ceil(prog * n);
  const parts: string[] = [];
  s.order.slice(0, shown).forEach((idx, k) => {
    const st = s.strokes[idx]; const frac = k === shown - 1 ? prog * n - (shown - 1) : 1;
    const pts = st.points; const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(5)},${p[1].toFixed(5)}`).join('') + (st.closed ? 'Z' : '');
    const col = opts.colour === false ? '#C7A568' : st.colour ?? '#C7A568';
    const len = pathLength(pts, !!st.closed);
    parts.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="${st.width ?? 0.015}" stroke-linecap="round" stroke-linejoin="round"${st.dashed ? ' stroke-dasharray="0.03 0.025"' : ` stroke-dasharray="${len}" stroke-dashoffset="${(len * (1 - Math.min(1, Math.max(0, frac)))).toFixed(5)}"`}/>`);
  });
  if (opts.labels !== false) for (const l of s.labels) parts.push(`<text x="${l.at[0]}" y="${l.at[1]}" fill="${opts.colour === false ? '#E8D9BB' : l.colour ?? '#E8D9BB'}" font-size="${l.size ?? 0.06}" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif">${l.text}</text>`);
  const bg = opts.bg ? `<rect x="-1.4" y="-1.4" width="2.8" height="2.8" fill="${opts.bg}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.4 -1.4 2.8 2.8" width="${size}" height="${size}" role="img" aria-label="${s.title}">${bg}${parts.join('')}</svg>`;
}
export function pathLength(p: Pt[], closed: boolean) {
  let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  if (closed && p.length > 1) L += Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]);
  return L;
}
