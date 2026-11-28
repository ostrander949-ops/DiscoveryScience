/**
 * Session configurations.  All are MODERN RESEARCH ADAPTATIONS (provenance:
 * modern_digital_adaptation).  Liber Samekh prescribes no duration; these timings
 * are research conveniences and are never imposed on the historical text.
 * Sessions are never lengthened automatically in response to EEG readings.
 */
export type PhaseKind = 'baseline_eo' | 'baseline_ec' | 'reading' | 'contemplation' | 'recovery' | 'manual';
export interface PhaseDef {
  kind: PhaseKind; label: string; seconds: number | null; eyes: 'open' | 'closed' | 'unknown';
  instruction: string; spoken: boolean; feedbackAllowed: boolean;
}
export interface Protocol {
  id: string; title: string; condition: 'liber_samekh' | 'secular_control' | 'manual';
  description: string; phases: PhaseDef[]; totalSeconds: number | null; readingSource: 'liber_samekh' | 'secular_text' | 'none';
}

const baseline = (sec: number): PhaseDef[] => [
  { kind: 'baseline_eo', label: 'Quiet baseline · eyes open', seconds: Math.floor(sec / 2), eyes: 'open', spoken: false, feedbackAllowed: false,
    instruction: 'Sit comfortably. Rest your gaze softly on the centre of the circle. Keep your jaw and face relaxed and stay still.' },
  { kind: 'baseline_ec', label: 'Quiet baseline · eyes closed', seconds: sec - Math.floor(sec / 2), eyes: 'closed', spoken: false, feedbackAllowed: false,
    instruction: 'Close your eyes. Breathe normally. A soft tone will tell you when to open them.' },
];
const P = (id: string, title: string, b: number, r: number, c: number, rec: number, condition: Protocol['condition'] = 'liber_samekh'): Protocol => {
  const secular = condition === 'secular_control';
  const phases: PhaseDef[] = [
    ...baseline(b * 60),
    { kind: 'reading', label: secular ? 'Reading · neutral text' : 'Historical reading and symbolic study', seconds: r * 60, eyes: 'open', spoken: false, feedbackAllowed: false,
      instruction: secular ? 'Read the neutral passage silently at your own pace.' : 'Read the passage silently and study its figure. Reading aloud is optional; if you speak, the interval is marked as speech.' },
    { kind: 'contemplation', label: secular ? 'Silent rest · eyes closed' : 'Silent contemplation · eyes closed', seconds: c * 60, eyes: 'closed', spoken: false, feedbackAllowed: true,
      instruction: secular ? 'Close your eyes and rest attention on the breath.' : 'Close your eyes. Hold the image and the passage you studied in mind, quietly. Nothing is expected to happen; simply attend.' },
    { kind: 'recovery', label: 'Quiet recovery', seconds: rec * 60, eyes: 'closed', spoken: false, feedbackAllowed: false,
      instruction: 'Let the imagery go. Notice the weight of your body and the sounds of the room. Open your eyes when the tone sounds.' },
  ];
  return { id, title, condition, phases, totalSeconds: phases.reduce((s, p) => s + (p.seconds ?? 0), 0), readingSource: secular ? 'secular_text' : 'liber_samekh',
    description: `${b}-min baseline (half eyes open, half eyes closed), ${r}-min ${secular ? 'neutral reading' : 'historical reading'}, ${c}-min ${secular ? 'silent rest' : 'silent contemplation'}, ${rec}-min recovery.` };
};

export const PROTOCOLS: Protocol[] = [
  P('standard20', 'Standard · 20 minutes', 3, 4, 10, 3),
  P('extended30', 'Extended · 30 minutes', 5, 5, 15, 5),
  P('brief10', 'Brief · 10 minutes', 2, 2, 4, 2),
  P('control20', 'Secular control · 20 minutes (matches Standard)', 3, 4, 10, 3, 'secular_control'),
  P('control30', 'Secular control · 30 minutes (matches Extended)', 5, 5, 15, 5, 'secular_control'),
  P('control10', 'Secular control · 10 minutes (matches Brief)', 2, 2, 4, 2, 'secular_control'),
  { id: 'manual', title: 'Manual recording', condition: 'manual', readingSource: 'none', totalSeconds: null,
    description: 'Open-ended recording for ordinary meditation or independent study. Mark phases yourself; stop whenever you wish.',
    phases: [{ kind: 'manual', label: 'Manual recording', seconds: null, eyes: 'unknown', spoken: false, feedbackAllowed: true, instruction: 'Record for as long as you wish. Use the markers to note what you are doing.' }] },
];
export const protocolById = (id: string) => PROTOCOLS.find((p) => p.id === id) ?? PROTOCOLS[0];

/**
 * Neutral control reading: original modern prose written for this app (no religious
 * or ceremonial content), similar in length to a Liber Samekh section.
 */
export const SECULAR_TEXT = {
  id: 'control.circle-geometry', provenance: 'modern_digital_adaptation',
  title: 'On drawing a circle',
  paragraphs: [
    'A circle can be drawn with nothing more than a peg, a length of cord and a pointed stick. Fix the peg, keep the cord taut, and walk the stick around it; every point the stick touches lies at the same distance from the centre.',
    'Surveyors used the same principle to lay out fields, and builders used it to set out the foundations of round towers. The length of the cord is the radius; twice that is the diameter; and the distance around is a little more than three diameters, a ratio that does not change however large or small the circle.',
    'Divide the circle by stepping the cord, still at full length, around its edge. It fits exactly six times. Joining every second mark gives a triangle; joining every mark gives a hexagon. With a straightedge added, the circle can also be divided into four and into five, though the fivefold division takes several more careful steps.',
  ],
};
