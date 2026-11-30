import { describe, expect, it } from 'vitest';
import { TEXT, lexicon, pronounce, LEXICON } from '../src/content/text';
import manifest from '../content/source_manifest.json';

describe('Historical source integrity', () => {
  it('Point I contains every section of the verified edition, in order', () => {
    expect(TEXT.point_I.sections.map((s) => s.letter)).toEqual(['A', 'Aa', 'B', 'C', 'D', 'E', 'F', 'Ff', 'G', 'Gg', 'H', 'J']);
    const titles = Object.fromEntries(TEXT.point_I.sections.map((s) => [s.letter, s.title]));
    expect(titles).toMatchObject({ A: 'The Oath', B: 'Air', C: 'Fire', D: 'Water', E: 'Earth', F: 'Spirit', G: 'Spirit', Gg: 'The Attainment' });
    expect(titles.H).toContain('Charge to the Spirit'); expect(titles.J).toContain('Proclamation of the Beast 666');
  });
  it('Point II comments on the same sections and Point III is present', () => {
    expect(TEXT.point_II.sections.map((s) => s.letter)).toEqual(['A', 'Aa', 'B', 'C', 'D', 'E', 'F', 'Ff', 'G', 'Gg', 'H', 'J']);
    expect(TEXT.point_III.sections[0].parts[0].paragraphs.join(' ')).toContain('The Adept who has mastered this Ritual');
  });
  it('opening and closing lines are verbatim', () => {
    expect(TEXT.point_I.sections[0].items[0].text).toBe('Thee I invoke, the Bornless One.');
    expect(TEXT.point_I.sections.find((s) => s.letter === 'Gg')!.items.at(-1)!.text).toBe('"The Heart Girt with a Serpent" is my name!');
    expect(TEXT.point_I.sections.find((s) => s.letter === 'J')!.items.map((i) => i.text)).toContain('Such are the Words!');
  });
  it('the directional system comes from Point II, not from a generic table', () => {
    const d = Object.fromEntries(TEXT.point_I.sections.filter((s) => s.direction).map((s) => [s.letter, s.direction!.quarter]));
    expect(d).toMatchObject({ B: 'East', C: 'South', D: 'West', E: 'North' });
    expect(d.F).toMatch(/Vertical/); 
    expect(TEXT.point_II.sections.find((s) => s.letter === 'B')!.parts[0].paragraphs.join(' ')).toContain('His direction is widdershins');
  });
  it('modern editorial footnotes are never reproduced, only recorded', () => {
    const all = [...TEXT.point_I.sections, ...TEXT.point_II.sections, ...TEXT.point_III.sections].flatMap((s) => s.notes);
    expect(all.length).toBeGreaterThan(60);
    for (const n of all) { if (n.attribution !== 'crowley') { expect(n.text).toBeNull(); expect(n.omitted_reason).toBeTruthy(); } else expect(n.text!.length).toBeGreaterThan(0); }
    const text = JSON.stringify(TEXT);
    for (const editorial of ['Hellraiser', 'Yes, Aleister', 'Goëtia version has', 'Kenneth Grant', 'Internet']) expect(text).not.toContain(editorial);
  });
  it('incomplete source lines are flagged unresolved rather than completed', () => {
    const s = JSON.stringify(TEXT.point_III);
    expect(s).toContain('applicable only to the relation');
    expect(TEXT.point_III.sections[0].parts[0].unresolved.length).toBeGreaterThanOrEqual(2);
  });
  it('content carries a version and witness hash', () => {
    expect(TEXT.text_version).toMatch(/^dccc-otohu-[0-9a-f]{12}$/);
    expect(TEXT.witness.sha256_of_retrieved_html).toMatch(/^[0-9a-f]{64}$/);
  });
  it('every cited source id exists in the manifest; unresolved sources are marked', () => {
    const ids = new Set(manifest.sources.map((s) => s.id));
    for (const e of Object.values(LEXICON.entries)) for (const s of e.sources) expect(ids.has(s)).toBe(true);
    expect(manifest.sources.find((s) => s.id === 'SRC-HERMETIC-APP4')!.status).toBe('unresolved');
  });
});

describe('Pronunciation engine', () => {
  it('lists every barbarous name with Crowley\'s verbatim gloss', () => {
    const lx = lexicon(); const ar = lx.find((x) => x.word === 'AR')!;
    expect(ar.gloss).toBe('"O breathing, flowing Sun!"');
    expect(lx.find((x) => x.word === 'ThIAF')!.occurrences).toEqual(['B', 'B']);
    expect(lx.filter((x) => x.gloss).length).toBeGreaterThan(50);
  });
  it('applies Crowley\'s own F rule and never claims certainty for voces magicae', () => {
    const p = pronounce('IAF', 'hebrew_derived'); expect(p.basis.join(' ')).toContain("Crowley's note to Section B");
    expect(pronounce('ABRASAX', 'vox_magica_uncertain').certainty).toBe('speculative');
    expect(pronounce('ISChURE', 'greek').guide).toContain('KH');
  });
});
