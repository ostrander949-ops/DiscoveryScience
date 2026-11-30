import { point1, point2, stripMarkers, TEXT } from '../content/text';

/**
 * THE GUIDED RITE — a modern guided practice that walks through Liber Samekh in the
 * order and orientation Crowley prescribes in Point II.
 *
 * Every step carries:
 *  - `crowley`: a VERBATIM sentence from Point II/III, looked up in the text database at
 *    load time (if the sentence cannot be found the build's tests fail, so a quote can
 *    never drift from the source);
 *  - `guidance`: modern, plainly labelled instructions for how to do this step today;
 *  - an EEG phase, so every window of the recording is attributed to the step it
 *    belongs to.
 * Modern additions (stillness, timed contemplation, return) are marked as such.
 * Nothing here claims to reproduce the historical operation or to produce contact.
 */
export type StepKind = 'prepare' | 'stillness' | 'banish' | 'read' | 'contemplate' | 'union' | 'return' | 'close';
export interface RiteStep {
  id: string; kind: StepKind; title: string; subtitle: string;
  phase: string; section: string; eyes: 'open' | 'closed' | 'unknown';
  seconds: number | null;             // null = at your own pace (you tap Continue)
  guidance: string[];                  // modern guidance (modern_digital_adaptation)
  crowley?: { text: string; ref: string };  // verbatim, author_commentary
  conception?: string;                 // verbatim Point I rubric, for visualisation
  passage?: string;                    // Point I section letter to display
  facing?: { bearing: number | null; label: string; boleskine?: boolean; vertical?: 'up' | 'withdrawn' };
  turn?: string;                        // movement instruction before the step
  colour: string; symbol?: string;      // geometry symbol id
  feedback: boolean; historical: boolean;
}
export type RitePace = 'full' | 'short';

/** Find the sentence of a Point II/III section that contains `needle`; returned verbatim. */
export function quote(point: 'II' | 'III', letter: string, needle: string): { text: string; ref: string } {
  const sec = point === 'II' ? point2(letter) : TEXT.point_III.sections[0];
  if (!sec) throw new Error(`No Point ${point} section ${letter}`);
  for (const part of sec.parts) for (const para of part.paragraphs) {
    const clean = stripMarkers(para);
    const i = clean.indexOf(needle);
    if (i < 0) continue;
    const start = Math.max(clean.lastIndexOf('. ', i) + 2, clean.lastIndexOf('! ', i) + 2, clean.lastIndexOf('? ', i) + 2, 0);
    const ends = ['. ', '! ', '? ', '; '].map((e) => clean.indexOf(e, i + needle.length)).filter((x) => x >= 0);
    const end = ends.length ? Math.min(...ends) + 1 : clean.length;
    return { text: clean.slice(start === 1 ? 0 : start, end).trim(), ref: `Point ${point}${point === 'II' ? ', Section ' + letter : ''}${part.line ? ', line ' + part.line : ''}` };
  }
  throw new Error(`Quote not found in Point ${point} ${letter}: ${needle}`);
}
const conceptionOf = (letter: string) => { const it = point1(letter)?.items.find((i) => i.type === 'rubric_conception'); return it ? stripMarkers(it.text!).replace(/^\(|\)$/g, '') : undefined; };

const ELEMENT: Record<string, { colour: string; bearing: number; quarter: string; light: string; symbol: string }> = {
  B: { colour: '#EACB70', bearing: 90, quarter: 'East', light: 'a shaft of golden light', symbol: 'pentagram-air' },
  C: { colour: '#C8402E', bearing: 180, quarter: 'South', light: 'flame-red rays', symbol: 'pentagram-fire' },
  D: { colour: '#4C7FD0', bearing: 270, quarter: 'West', light: 'blue radiance', symbol: 'pentagram-water' },
  E: { colour: '#4FA36A', bearing: 0, quarter: 'North', light: 'flowers of green flame', symbol: 'pentagram-earth' },
};

export function buildRite(pace: RitePace = 'full'): RiteStep[] {
  const T = (full: number, short: number) => (pace === 'full' ? full : short);
  const steps: RiteStep[] = [];
  const add = (s: RiteStep) => steps.push(s);
  const contemplate = (letter: string, title: string, prompt: string[], seconds: number, extra: Partial<RiteStep> = {}) => add({
    id: `contemplate-${letter}`, kind: 'contemplate', title, subtitle: `Section ${letter} · silent contemplation`, phase: 'section_contemplation', section: `I.${letter}`, eyes: 'closed',
    seconds, guidance: prompt, colour: '#8064BC', feedback: true, historical: false, ...extra,
  });

  add({ id: 'prepare', kind: 'prepare', title: 'Prepare the space', subtitle: 'Before the rite', phase: 'preparation', section: '', eyes: 'open', seconds: null, colour: '#C7A568', feedback: false, historical: false,
    guidance: ['Find a quiet place where you will not be disturbed. Stand, or sit upright — both are fine.', 'Settle the headset so every sensor touches the scalp. The dots below turn green when contact is good.', 'Keep the phone where you can see it. You can pause, go back, or end at any moment, and a grounding exit is always one tap away.'],
    crowley: quote('II', 'A', 'Let the Adeptus Minor be standing in this circle on the square of Tiphereth') });
  add({ id: 'stillness-open', kind: 'stillness', title: 'Stillness · eyes open', subtitle: 'Your personal baseline', phase: 'baseline_eo', section: '', eyes: 'open', seconds: T(120, 90), colour: '#C7A568', feedback: false, historical: false,
    guidance: ['Rest your gaze softly on the centre of the circle.', 'Let the jaw, forehead and shoulders soften. Breathe normally.', 'This quiet minute is your reference point: everything later is compared with you, here, now.'] });
  add({ id: 'stillness-closed', kind: 'stillness', title: 'Stillness · eyes closed', subtitle: 'Your personal baseline', phase: 'baseline_ec', section: '', eyes: 'closed', seconds: T(120, 90), colour: '#C7A568', feedback: false, historical: false,
    guidance: ['Close your eyes. Simply notice the breath.', 'A soft bell will tell you when to open them.'] });
  add({ id: 'banish', kind: 'banish', title: 'Banishing and consecration', subtitle: 'Preparing the circle', phase: 'banishing', section: '', eyes: 'open', seconds: null, colour: '#C7A568', feedback: false, historical: true,
    guidance: ['Liber Samekh does not spell this out; it assumes a banishing you already know.', 'If you have one (for example the pentagram ritual of Liber O), perform it now.', 'Otherwise, stand quietly and imagine the space around you swept clear, and a circle of light drawn about you. Tap Continue when ready.'],
    crowley: quote('II', 'A', 'He prepares the circle by the usual formulae of Banishing and Consecration') });

  // Sections A and Aa — the Oath, at the centre
  add({ id: 'read-A', kind: 'read', title: 'The Oath', subtitle: 'Section A · at the centre', phase: 'reading', section: 'I.A', passage: 'A', eyes: 'open', seconds: null, colour: '#EACB70', feedback: false, historical: true,
    facing: { bearing: null, label: 'At the centre of the circle' },
    guidance: ['You stand at the centre — the "square of Tiphereth".', 'Read each line slowly, aloud or silently. Let each phrase land before the next.', 'These lines name the Bornless One as creator of the opposites: earth and heaven, night and day, darkness and light.'],
    crowley: quote('II', 'A', 'Each phrase must be realized with full concentration of force') });
  contemplate('A', 'Rest in the Oath', ['Close your eyes.', 'Hold one phrase of the Oath in mind — whichever stayed with you.', 'If the mind wanders, return gently to the phrase.'], T(60, 30));
  add({ id: 'read-Aa', kind: 'read', title: 'The claim of the Prophet', subtitle: 'Section Aa · at the centre', phase: 'reading', section: 'I.Aa', passage: 'Aa', eyes: 'open', seconds: null, colour: '#EACB70', feedback: false, historical: true,
    facing: { bearing: null, label: 'At the centre of the circle' },
    guidance: ['Here the speaker names himself as the Prophet who received the Mysteries.', 'Crowley wrote his own identity into these lines and advised each practitioner to put their own magical name in its place. You may read it as printed, or substitute your own.'],
    crowley: quote('II', 'Aa', 'The Beast 666 Himself used') });

  // Elements: widdershins three-quarter curves, Air -> Fire -> Water -> Earth
  const order = ['B', 'C', 'D', 'E'];
  const quotes: Record<string, { text: string; ref: string }> = {
    B: quote('II', 'B', 'This Section B invokes Air in the East'), C: quote('II', 'C', 'The adept now invokes Fire in the South'),
    D: quote('II', 'D', 'He invokes Water in the West'), E: quote('II', 'E', 'He goes to the North to invoke Earth'),
  };
  const circuit = quote('II', 'B', 'His direction is widdershins');
  const titles: Record<string, string> = { B: 'Air in the East', C: 'Fire in the South', D: 'Water in the West', E: 'Earth in the North' };
  order.forEach((L, i) => {
    const e = ELEMENT[L];
    add({ id: `read-${L}`, kind: 'read', title: titles[L], subtitle: `Section ${L} · ${e.quarter}`, phase: 'reading', section: `I.${L}`, passage: L, eyes: 'open', seconds: null, colour: e.colour, symbol: e.symbol,
      feedback: false, historical: true, facing: { bearing: e.bearing, label: `Face ${e.quarter}` },
      turn: i === 0 ? 'Turn to face East.' : `Walk or turn widdershins (anticlockwise) three-quarters of the way round the circle, to the ${e.quarter}.`,
      guidance: [
        `Picture ${e.light} reaching out from you, beyond the edge of the circle.`,
        'Speak or read the names one by one, with their meanings. With each name, imagine the light reaching twice as far as before.',
        'At the last name, let the light flow back into you. Then read the closing charge — "Hear me, and make all Spirits subject unto Me…".',
      ],
      crowley: i === 1 ? { text: `${quotes[L].text} … ${circuit.text}`, ref: `${quotes[L].ref}; ${circuit.ref}` } : quotes[L], conception: conceptionOf(L) });
    contemplate(L, `Absorb ${titles[L].split(' ')[0]}`, [
      'Close your eyes.', `Rest in the image Crowley gives for this quarter, and in its colour.`, 'Let it fill you, then let it settle.',
    ], T(60, 30), { colour: e.colour, conception: conceptionOf(L) });
  });

  // Spirit — return to the centre, facing Boleskine
  add({ id: 'read-F', kind: 'read', title: 'Spirit · rising', subtitle: 'Section F · centre, facing Boleskine', phase: 'reading', section: 'I.F', passage: 'F', eyes: 'open', seconds: null, colour: '#8064BC', symbol: 'pentagram-spirit-active',
    feedback: false, historical: true, facing: { bearing: null, label: 'Face the direction of Boleskine', boleskine: true, vertical: 'up' }, turn: 'Return to the centre of the circle and face the direction of Boleskine.',
    guidance: ['This time the will is sent upward, not outward.', 'As you read the names, imagine a line of light rising from the crown of your head.', 'At the last word, imagine a single clear drop — your offering — at the top of that line.'],
    crowley: quote('II', 'F', 'He then vibrates the Names extending his will in the same way as before, but vertically upward') });
  contemplate('F', 'Rest at the summit', ['Close your eyes.', 'Hold attention gently at the crown of the head.', 'Nothing needs to happen. Simply wait, attentive.'], T(60, 30), { colour: '#8064BC' });
  add({ id: 'read-Ff', kind: 'read', title: 'The Lord of the Universe', subtitle: 'Section Ff · centre', phase: 'reading', section: 'I.Ff', passage: 'Ff', eyes: 'open', seconds: null, colour: '#8064BC', feedback: false, historical: true,
    facing: { bearing: null, label: 'Centre, facing Boleskine', boleskine: true },
    guidance: ['Read these four lines softly, as a first glimpse rather than a command.', 'Crowley explains the "Winds" as your own thoughts — the ones that have stood in the way.'],
    crowley: quote('II', 'Ff', 'The "Winds" are his thoughts') });
  add({ id: 'read-G', kind: 'read', title: 'Spirit · receiving', subtitle: 'Section G · centre', phase: 'reading', section: 'I.G', passage: 'G', eyes: 'open', seconds: null, colour: '#8064BC', symbol: 'pentagram-spirit-passive',
    feedback: false, historical: true, facing: { bearing: null, label: 'Centre, facing Boleskine', boleskine: true },
    guidance: ['The direction turns around: now you receive rather than send.', 'Read the names more quietly. Afterwards, let the effort go completely.'],
    crowley: quote('II', 'G', 'He now repeats the signs as before, save that he makes the Passive Invoking Pentagram of Spirit') });
  contemplate('G', 'Stillness within', ['Close your eyes.', 'Let attention sink inward and become receptive.', 'Let any sound, image or feeling come and go without holding it.'], T(90, 45), { colour: '#8064BC' });
  add({ id: 'read-Gg', kind: 'read', title: 'The Attainment', subtitle: 'Section Gg · in the body', phase: 'reading', section: 'I.Gg', passage: 'Gg', eyes: 'open', seconds: null, colour: '#EACB70', feedback: false, historical: true,
    facing: { bearing: null, label: 'Withdrawn into the body' },
    guidance: ['Feel your whole body: feet, hands, breath.', 'Read the declarations "I am He…" slowly, in the first person.'],
    crowley: quote('II', 'Gg', 'He says this, with his Scin-Laeca wholly withdrawn into his physical body') });
  add({ id: 'read-H', kind: 'read', title: 'The Charge to the Spirit', subtitle: 'Section H', phase: 'reading', section: 'I.H', passage: 'H', eyes: 'open', seconds: null, colour: '#C7A568', feedback: false, historical: true,
    guidance: ['A single sentence: a going-forth together.'], crowley: quote('II', 'H', 'This recapitulation demands the going forth together') });
  add({ id: 'read-J', kind: 'read', title: 'The Proclamation', subtitle: 'Section J', phase: 'reading', section: 'I.J', passage: 'J', eyes: 'open', seconds: null, colour: '#C7A568', feedback: false, historical: true,
    guidance: ['The rite closes with Crowley\'s own word and the formula "Such are the Words!"'], crowley: quote('II', 'J', 'And let him then end all, saying, Such are the Words!') });

  add({ id: 'union', kind: 'union', title: 'Silence', subtitle: 'Extended contemplation', phase: 'contemplation', section: '', eyes: 'closed', seconds: T(480, 240), colour: '#8064BC', feedback: true, historical: false,
    guidance: ['Close your eyes and remain in silence.', 'There is nothing to achieve and nothing to wait for. Simply attend.', 'If any strong feeling arises, you can open your eyes, breathe, or tap Ground & exit.'],
    crowley: quote('III', '', 'Silence is nobler') });
  add({ id: 'return', kind: 'return', title: 'Return', subtitle: 'Grounding', phase: 'recovery', section: '', eyes: 'closed', seconds: T(180, 120), colour: '#4FA36A', feedback: false, historical: false,
    guidance: ['Let the images go.', 'Feel the weight of the body and the floor beneath you. Notice the sounds of the room.', 'Open your eyes when the bell sounds.'],
    crowley: quote('III', '', 'He must give time a chance to redress his balance') });
  add({ id: 'close', kind: 'close', title: 'Such are the Words', subtitle: 'The rite is complete', phase: 'complete', section: '', eyes: 'open', seconds: null, colour: '#EACB70', feedback: false, historical: false,
    guidance: ['Take a moment before getting up.', 'Next: write down what you noticed while it is fresh, then look at your journey report.'] });
  return steps;
}
export const riteSeconds = (steps: RiteStep[], readingEstimate = 60) => steps.reduce((s, x) => s + (x.seconds ?? (x.kind === 'read' ? readingEstimate : 30)), 0);

/** What the narrator says at the start of a step (identical text => identical cached clip). */
export const narrationText = (s: RiteStep) => `${s.title}. ${s.turn ? s.turn + ' ' : ''}${s.guidance.join(' ')}`;
/** The words of a Point I section as read aloud: each barbarous name followed by Crowley's gloss. */
export function passageText(letter: string): string {
  const sec = point1(letter); if (!sec) return '';
  return sec.items.map((it) => stripMarkers(it.type === 'barbarous_name' ? `${it.name_clean}. ${(it.gloss ?? '').replace(/^"|"$/g, '')}` : it.text ?? '')).join('\n');
}
