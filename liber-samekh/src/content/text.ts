import textData from '../../content/liber_samekh.json';
import lexData from '../../content/lexicon_classification.json';
import manifest from '../../content/source_manifest.json';

export type Provenance = 'primary_text' | 'author_commentary' | 'historical_contextualization' | 'later_interpretation' | 'modern_digital_adaptation' | 'unresolved';
export const PROVENANCE_LABEL: Record<Provenance, string> = {
  primary_text: 'Primary text', author_commentary: "Author's commentary", historical_contextualization: 'Historical context',
  later_interpretation: 'Later interpretation', modern_digital_adaptation: 'Modern digital adaptation', unresolved: 'Unresolved',
};
export interface Note { n: string; attribution: 'crowley' | 'editorial' | 'uncertain'; text: string[] | null; provenance: Provenance; omitted_reason?: string; }
export interface Item { type: 'invocation_line' | 'barbarous_name' | 'rubric_conception' | 'charge_refrain'; text?: string; name?: string; gloss?: string; name_clean?: string; unresolved?: string; suspected_transcription_error?: string[]; }
export interface Section1 { id: string; letter: string; title: string; items: Item[]; notes: Note[]; direction: null | { element: string; quarter: string; bearing_deg: number | null; colour: string | null; colour_hex: string; zootype: string | null; point2_ref: string }; }
export interface Part { line: string | null; paragraphs: string[]; unresolved: number[]; suspected_transcription_error?: string[]; }
export interface Section2 { id: string; letter: string; parts: Part[]; notes: Note[]; }

export const TEXT = textData as unknown as {
  text_version: string; work: string; author: string; first_publication: string; composition: string; front_matter: string[];
  witness: { id: string; url: string; retrieved_utc: string; sha256_of_retrieved_html: string; note: string };
  point_I: { heading: string[]; sections: Section1[] }; point_II: { heading: string[]; sections: Section2[] }; point_III: { heading: string[]; sections: Section2[] };
};
export const SOURCES = manifest as unknown as { sources: { id: string; title: string; role: string; status?: string; note?: string; url?: string; author?: string; date?: string; copyright?: { status: string; reasoning?: string } }[]; provenance_classes: Record<string, string> };
export const LEXICON = lexData as unknown as { categories: Record<string, string>; entries: Record<string, { category: string; note?: string; sources: string[] }>; pronunciation_policy: string };

export const sectionIds = () => TEXT.point_I.sections.map((s) => s.letter);
export const point1 = (letter: string) => TEXT.point_I.sections.find((s) => s.letter === letter);
export const point2 = (letter: string) => TEXT.point_II.sections.find((s) => s.letter === letter);
export const SECTION_TITLES: Record<string, string> = Object.fromEntries(TEXT.point_I.sections.map((s) => [s.letter, s.title || (s.letter === 'Aa' ? '(continuation of the Oath)' : s.letter === 'Ff' ? '(continuation of Spirit)' : '')]));

/** Every barbarous name in Point I, in order, with Crowley's gloss (verbatim). */
export interface LexEntry { word: string; section: string; gloss: string; category: string; note?: string; occurrences: string[]; }
export function lexicon(): LexEntry[] {
  const out = new Map<string, LexEntry>();
  for (const s of TEXT.point_I.sections) for (const it of s.items) {
    if (it.type !== 'barbarous_name') continue;
    const w = it.name_clean!; const e = out.get(w);
    if (e) { e.occurrences.push(s.letter); continue; }
    const c = LEXICON.entries[w];
    out.set(w, { word: w, section: s.letter, gloss: (it.gloss ?? '').replace(/\{[^}]+\}/g, ''), category: c?.category ?? 'vox_magica_uncertain', note: c?.note, occurrences: [s.letter] });
  }
  for (const [w, c] of Object.entries(LEXICON.entries)) if (!out.has(w)) out.set(w, { word: w, section: '', gloss: '', category: c.category, note: c.note, occurrences: [] });
  return [...out.values()];
}

/**
 * Pronunciation GUIDANCE (modern_digital_adaptation).  Derived mechanically from
 * (a) Crowley's own statement in his note to Section B — "The letter F is used to
 * represent the Hebrew Vau and the Greek Digamma; its sound lies between those of the
 * English long o and long oo" — and (b) labelled modern conventions for his
 * transliteration (Th, Ph, Ch, Rh as Greek theta, phi, chi, rho; continental vowels).
 * Never presented as the correct or historical pronunciation.
 */
export interface Pron { guide: string; syllables: string[]; certainty: 'conventional' | 'uncertain' | 'speculative'; basis: string[]; }
export function pronounce(word: string, category: string): Pron {
  const basis: string[] = [];
  const parts = word.split(/[-\s:]+/).filter(Boolean);
  const map: [RegExp, string, string][] = [
    [/Th/g, 'th', 'Th = Greek theta, as in "thin" (modern convention)'], [/Ph/g, 'f', 'Ph = Greek phi, commonly read "f" (modern convention)'],
    [/Ch/g, 'kh', 'Ch = Greek chi, as in Scottish "loch" (modern convention)'], [/Rh/g, 'r', 'Rh = Greek rho with breathing, read "r"'],
    [/SZ$/g, 'z', 'final SZ: Crowley\'s spelling; read as "z" by convention'], [/F/g, 'ō͞o', "F = between long o and long oo (Crowley's note to Section B)"], [/GN$/g, 'ng', 'GN = nasal (Crowley, note to Section F)'],
  ];
  const syl = parts.map((p) => {
    let s = p;
    for (const [re, rep, why] of map) if (re.test(s)) { s = s.replace(re, rep); if (!basis.includes(why)) basis.push(why); }
    return s.toLowerCase().replace(/ae/g, 'a-e').replace(/ou/g, 'oo').replace(/([aeiou])(?=[aeiou])/g, '$1-');
  });
  basis.push('Vowels read with continental values: a as in "father", e as in "they", i as in "machine", o as in "go", u as in "rule" (modern convention).');
  const certainty: Pron['certainty'] = category === 'greek' || category === 'hebrew_derived' ? 'conventional' : category === 'egyptian_derived' ? 'uncertain' : 'speculative';
  return { guide: syl.join(' · ').toUpperCase(), syllables: syl, certainty, basis };
}
export const CERTAINTY_LABEL = {
  conventional: 'Conventional reading of a known word; ancient pronunciation itself differed.',
  uncertain: 'Egyptian name in a 1900s transliteration; ancient vowels are largely unknown.',
  speculative: 'Barbarous name: no attested pronunciation exists. This is a reading of the spelling only.',
};
export const stripMarkers = (s: string) => s.replace(/\{([^}]+)\}/g, '');
