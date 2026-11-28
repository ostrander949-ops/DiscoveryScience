import { app } from '../../app/state';
import { lexicon, PROVENANCE_LABEL, SOURCES, TEXT } from '../../content/text';
import { speak } from '../../native/bridge';
import { esc, tag } from '../dom';
import { allPoint1, point1Html, point2, point2Html, pronunciationHtml } from '../textview';

export function bindTextInteractions(root: HTMLElement) {
  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const word = t.closest<HTMLElement>('[data-word]')?.dataset.word;
    if (word) { const box = document.createElement('div'); box.className = 'fullscreen'; box.innerHTML = pronunciationHtml(word); document.body.appendChild(box);
      box.addEventListener('click', (ev) => { const x = ev.target as HTMLElement; if (x.dataset.close !== undefined) box.remove(); if (x.dataset.speak) void speak(x.dataset.speak.replace(/-/g, ' '), app.settings.ttsRate); }); return; }
    const note = t.closest<HTMLElement>('[data-note]')?.dataset.note;
    if (note) { const [sec, n] = note.split(':'); document.getElementById(`note-${sec}-${n}`)?.scrollIntoView({ behavior: app.settings.reducedMotion ? 'auto' : 'smooth', block: 'center' }); }
  });
}

export function renderLiber(root: HTMLElement, params: URLSearchParams) {
  const view = params.get('view') ?? 'reader';
  const sec = params.get('s') ?? 'A';
  const secs = allPoint1();
  const tabs = [['reader', 'Ritual & commentary'], ['study', 'Whole text'], ['names', 'Barbarous names'], ['about', 'About this edition']];
  root.innerHTML = `<h1>Liber DCCC</h1><p class="sub">${esc(TEXT.front_matter.slice(0, 4).join(' · '))}</p>
    <div class="seclist" role="tablist">${tabs.map(([k, l]) => `<button class="ghost ${k === view ? 'active' : ''}" data-view="${k}">${l}</button>`).join('')}</div><div id="body"></div>`;
  root.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/liber?view=${b.dataset.view}`; }));
  const body = root.querySelector('#body') as HTMLElement;
  bindTextInteractions(body);
  if (view === 'reader') {
    const s = secs.find((x) => x.letter === sec) ?? secs[0];
    const c2 = point2(s.letter);
    const i = secs.indexOf(s);
    body.innerHTML = `<div class="panel"><div class="seclist">${secs.map((x) => `<button class="ghost ${x.letter === s.letter ? 'active' : ''}" data-s="${x.letter}" aria-label="Section ${x.letter}">${x.letter}</button>`).join('')}</div></div>
      <div class="panel">${point1Html(s)}</div>
      ${c2 ? `<div class="panel">${point2Html(c2, 'II')}</div>` : `<div class="panel"><p class="sub">Point II has no separate commentary for Section ${esc(s.letter)}.</p></div>`}
      ${s.letter === 'G' || s.letter === 'Gg' ? `<div class="panel"><p>Point III (the Scholion on Sections G & Gg) is in <a href="#/liber?view=study#point3">Whole text</a>.</p></div>` : ''}
      <div class="row" style="justify-content:space-between">${i > 0 ? `<button class="ghost" data-s="${secs[i - 1].letter}">← ${secs[i - 1].letter}</button>` : '<span></span>'}${i < secs.length - 1 ? `<button data-s="${secs[i + 1].letter}">${secs[i + 1].letter} →</button>` : ''}</div>`;
    body.querySelectorAll<HTMLElement>('[data-s]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/liber?view=reader&s=${b.dataset.s}`; }));
  } else if (view === 'study') {
    body.innerHTML = `<div class="panel"><h2>${esc(TEXT.front_matter[0])}</h2>${TEXT.front_matter.slice(1).map((l) => `<p style="font-family:var(--serif);margin:.2em 0">${esc(l)}</p>`).join('')}</div>
      <div class="panel"><h2>POINT I</h2>${TEXT.point_I.heading.map((l) => `<p style="font-family:var(--serif);margin:.2em 0">${esc(l.replace('*', ''))}</p>`).join('')}</div>
      ${secs.map((s) => `<div class="panel">${point1Html(s)}</div>`).join('')}
      <div class="panel"><h2>POINT II</h2><p style="font-family:var(--serif)">${esc(TEXT.point_II.heading.join(' ').replace(/\d$/, ''))}</p></div>
      ${TEXT.point_II.sections.map((s) => `<div class="panel">${point2Html(s, 'II')}</div>`).join('')}
      <div class="panel" id="point3"><h2>POINT III</h2>${TEXT.point_III.sections.map((s) => point2Html(s, 'III')).join('')}</div>`;
  } else if (view === 'names') {
    const lx = lexicon().filter((x) => x.gloss);
    body.innerHTML = `<div class="panel"><p>Tap a name for Crowley's interpretation, its linguistic classification and a reading guide with an explicit uncertainty level.</p>
      <div class="scroll-x"><table><thead><tr><th>Name</th><th>Section</th><th>Crowley's gloss</th><th>Classification</th></tr></thead><tbody>
      ${lx.map((x) => `<tr><td><button class="name" style="font-size:1.05rem" data-word="${esc(x.word)}">${esc(x.word)}</button></td><td>${esc(x.occurrences.join(', '))}</td><td><i>${esc(x.gloss)}</i></td><td>${esc(x.category.replace(/_/g, ' '))}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  } else {
    body.innerHTML = `<div class="panel"><h2>About this digital edition</h2>
      <p><b>Text.</b> ${esc(TEXT.first_publication)}. ${esc(TEXT.composition)}</p>
      <p><b>Witness used.</b> <a href="${esc(TEXT.witness.url)}" rel="noopener">${esc(TEXT.witness.url)}</a>, retrieved ${esc(TEXT.witness.retrieved_utc)}; ${esc(TEXT.witness.note)} SHA-256 of the retrieved page: <span class="mono" style="word-break:break-all">${esc(TEXT.witness.sha256_of_retrieved_html)}</span>.</p>
      <p><b>What is reproduced.</b> Crowley's text of Points I–III, with original section lettering, capitalisation, transliterations and his own footnotes. Modern editorial footnotes from the web witness are not reproduced; their positions are kept. Probable transcription slips are flagged and left as printed. Sentences the witness leaves incomplete are flagged and not reconstructed.</p>
      <p><b>Provenance labels.</b> ${Object.entries(PROVENANCE_LABEL).map(([k, v]) => tag(k, v)).join(' ')}</p>
      <h3>Sources and open questions</h3><div class="scroll-x"><table><thead><tr><th>ID</th><th>Source</th><th>Status</th></tr></thead><tbody>
      ${SOURCES.sources.map((s) => `<tr><td class="mono">${esc(s.id)}</td><td>${esc(s.title)}${s.note ? `<br><span class="sub">${esc(s.note)}</span>` : ''}</td><td>${esc(s.status ?? s.role)}</td></tr>`).join('')}</tbody></table></div>
      <p class="sub">Copyright: Crowley's text was first published in 1929 and is believed to be in the public domain in the United States and in life+70 jurisdictions; this has not been legally verified for every territory (see HISTORICAL_SOURCES.md).</p></div>`;
  }
}
