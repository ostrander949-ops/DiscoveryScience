import { CERTAINTY_LABEL, LEXICON, lexicon, Note, point1, point2, pronounce, PROVENANCE_LABEL, Section1, Section2, stripMarkers, TEXT } from '../content/text';
import { esc, tag } from './dom';

const withNotes = (s: string, sec: string) => esc(s).replace(/\{([^}]+)\}/g, (_, n) => `<sup class="note" data-note="${sec}:${n}" role="button" tabindex="0" aria-label="note ${n}">${n}</sup>`);

export function notesHtml(notes: Note[], sec: string): string {
  if (!notes.length) return '';
  return `<div class="notes">${notes.map((n) => `<div id="note-${esc(sec)}-${esc(n.n)}" class="${n.text ? '' : 'omitted'}"><b>[${esc(n.n)}]</b> ${n.text
      ? `${n.text.map((p) => esc(stripMarkers(p))).join('<br>')} ${tag('author_commentary', "Crowley's note")}${(n as any).editorial_continuation_omitted ? ` <span class="omitted">(a modern editorial continuation of this note is omitted)</span>` : ''}`
      : `${esc(n.omitted_reason ?? '')} ${tag(n.provenance, PROVENANCE_LABEL[n.provenance])}`}</div>`).join('')}
    <p class="sub">Footnote attributions are provisional until collated with the 1929 printing.</p></div>`;
}

export function point1Html(s: Section1): string {
  const id = `I.${s.letter}`;
  const items = s.items.map((it) => {
    const flag = it.unresolved ? ` ${tag('unresolved', 'incomplete in source')}` : it.suspected_transcription_error ? ` ${tag('warn', 'possible transcription slip — kept as printed')}` : '';
    switch (it.type) {
      case 'barbarous_name': return `<div><button class="name" data-word="${esc(it.name_clean!)}">${withNotes(it.name!, id)}</button><div class="gloss">${withNotes(it.gloss!, id)}${flag}</div></div>`;
      case 'rubric_conception': return `<div class="line rubric">${withNotes(it.text!, id)}${flag}</div>`;
      case 'charge_refrain': return `<div class="line refrain">${withNotes(it.text!, id)}${flag}</div>`;
      default: return `<div class="line">${withNotes(it.text!, id)}${flag}</div>`;
    }
  }).join('');
  const d = s.direction;
  return `<div class="row" style="justify-content:space-between"><h2>Section ${esc(s.letter)}${s.title ? ' — ' + esc(s.title) : ''}</h2>${tag('primary_text', 'Primary text · Point I')}</div>
    ${d ? `<p class="sub">Point II assigns this section: <b style="color:${d.colour_hex}">${esc(d.element)} · ${esc(d.quarter)}</b>${d.colour ? ` · ${esc(d.colour)}` : ''}. <i>${esc(d.point2_ref)}</i></p>` : ''}
    <div class="text-block">${items}</div>${notesHtml(s.notes, id)}`;
}

export function point2Html(s: Section2, point: 'II' | 'III'): string {
  const id = `${point}.${s.letter}`;
  const parts = s.parts.map((p) => `${p.line ? `<h3>Line ${esc(p.line)}</h3>` : ''}${p.paragraphs.map((t, i) => `<p>${withNotes(t, id)}${p.unresolved.includes(i) ? ' ' + tag('unresolved', 'sentence incomplete in the source witness — not reconstructed') : ''}</p>`).join('')}`).join('');
  return `<div class="row" style="justify-content:space-between"><h3>${point === 'II' ? `Point II — commentary on Section ${esc(s.letter)}` : 'Point III — Scholion on Sections G & Gg: "The Seeds of Immortality"'}</h3>${tag('author_commentary', "Author's commentary")}</div>
    <div style="font-family:var(--serif);font-size:1.08rem">${parts}</div>${notesHtml(s.notes, id)}`;
}

export function pronunciationHtml(word: string): string {
  const e = lexicon().find((x) => x.word === word); const cat = e?.category ?? 'vox_magica_uncertain'; const p = pronounce(word, cat);
  return `<div class="panel" role="dialog" aria-label="${esc(word)}">
    <div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(word)}</h2><button class="ghost" data-close>Close</button></div>
    ${e?.gloss ? `<p><b>Crowley's interpretation</b> (Point I gloss, verbatim): <i>${esc(e.gloss)}</i> ${tag('primary_text', 'Primary text')}</p>` : ''}
    <p><b>Classification:</b> ${esc(LEXICON.categories[cat] ?? cat)} ${tag('historical_contextualization', 'Historical context')}</p>
    ${e?.note ? `<p>${esc(e.note)}</p>` : ''}
    <p><b>Reading guide:</b> <span class="mono" style="color:var(--solar)">${esc(p.guide)}</span> ${tag('modern_digital_adaptation', 'Modern guidance')}</p>
    <p class="warnbox"><b>Uncertainty — ${esc(p.certainty)}.</b> ${esc(CERTAINTY_LABEL[p.certainty])}</p>
    <details><summary>Basis of the guide</summary><ul>${p.basis.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></details>
    ${e?.occurrences.length ? `<p class="sub">Occurs in section(s): ${e.occurrences.map(esc).join(', ')}</p>` : ''}
    <div class="row"><button data-speak="${esc(word)}" class="ghost">Hear device text-to-speech</button><a class="btn ghost" href="#/library?tab=audio&passage=${encodeURIComponent('word:' + word)}">Record / import audio</a></div>
    <p class="sub">Text-to-speech reads the spelling with your phone's English voice; it is not an authentic pronunciation.</p></div>`;
}

export const allPoint1 = () => TEXT.point_I.sections;
export { point1, point2 };
