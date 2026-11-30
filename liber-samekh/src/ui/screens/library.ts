import { app } from '../../app/state';
import { audio } from '../../audio/engine';
import { AudioLibrary, MicRecorder } from '../../audio/library';
import { COMPARISON, ESSAYS, SUPPLEMENTARY } from '../../content/library';
import { PROVENANCE_LABEL, SOURCES, TEXT, lexicon } from '../../content/text';
import { esc, tag, toast } from '../dom';

export async function renderLibrary(root: HTMLElement, params: URLSearchParams) {
  const tab = params.get('tab') ?? 'history';
  const tabs = [['history', 'History & essays'], ['compare', 'Comparison'], ['supp', 'Supplementary works'], ['sources', 'Sources'], ['audio', 'Narration audio']];
  root.innerHTML = `<h1>Scholar's Library</h1><div class="seclist">${tabs.map(([k, l]) => `<button class="ghost ${k === tab ? 'active' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div id="body"></div>`;
  root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/library?tab=${b.dataset.tab}`; }));
  const body = root.querySelector('#body') as HTMLElement;
  const src = (id: string) => SOURCES.sources.find((s) => s.id === id);
  if (tab === 'history') {
    body.innerHTML = ESSAYS.map((e) => `<div class="panel"><h2>${esc(e.title)}</h2>${e.paras.map((p) => `<p>${esc(p.text)} ${tag(p.provenance ?? 'historical_contextualization', PROVENANCE_LABEL[p.provenance ?? 'historical_contextualization'])}${p.cites.length ? `<br><span class="sub">Sources: ${p.cites.map((c) => esc(src(c)?.title ?? c)).join('; ')}</span>` : ''}</p>`).join('')}</div>`).join('');
  } else if (tab === 'compare') {
    body.innerHTML = `<div class="panel"><p>Development of the text, stage by stage. Only Liber Samekh has been ingested in this build; the other columns show what is known in summary, and full texts are marked <b>pending</b> rather than reconstructed from memory.</p>
      <div class="scroll-x"><table><thead><tr><th>Samekh §</th><th>1. Stele of Jeu (PGM V)</th><th>2. Goodwin 1852</th><th>3. Bornless Invocation (Goetia 1904)</th><th>4. Liber Samekh (1929)</th><th>Note</th></tr></thead><tbody>
      ${COMPARISON.map((c) => { const s = TEXT.point_I.sections.find((x) => x.letter === c.section.split('–')[0]); const first = s?.items.find((i) => i.type !== 'barbarous_name'); return `<tr><td>${esc(c.section)}</td><td>${esc(c.stele)} ${tag('historical_contextualization', 'summary')}</td><td>${tag('unresolved', c.goodwin)}</td><td>${tag('unresolved', c.goetia)}</td><td style="font-family:var(--serif)">${esc((first?.text ?? '').replace(/\{[^}]+\}/g, ''))} <a href="#/liber?view=reader&s=${encodeURIComponent(c.section.split('–')[0])}">read</a></td><td>${esc(c.note)}</td></tr>`; }).join('')}
      </tbody></table></div><p class="sub">5. Modern interpretations: see "Psychological and religious interpretations" under History & essays.</p></div>`;
  } else if (tab === 'supp') {
    body.innerHTML = `<div class="panel"><p>These works are cited by, or commonly used with, Liber Samekh. They are listed so the reader can follow its references; they are <b>not</b> part of the ritual, and nothing from them is merged into it.</p>${SUPPLEMENTARY.map((s) => `<p><b>${esc(s.title)}</b> — ${esc(s.relation)} ${tag('historical_contextualization', 'Supplementary')}</p>`).join('')}</div>`;
  } else if (tab === 'sources') {
    body.innerHTML = `<div class="panel scroll-x"><table><thead><tr><th>ID</th><th>Title</th><th>Role</th><th>Status / note</th></tr></thead><tbody>${SOURCES.sources.map((s) => `<tr><td class="mono">${esc(s.id)}</td><td>${s.url ? `<a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}${s.author ? `<br><span class="sub">${esc(s.author)}</span>` : ''}</td><td>${esc(s.role)}</td><td>${esc(s.status ?? '')} ${esc(s.note ?? '')}${s.copyright ? `<br><span class="sub">Copyright: ${esc(s.copyright.status)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  } else {
    const lib = new AudioLibrary(app.store); const idx = await lib.index(); const stale = idx.filter((a) => a.textVersion !== TEXT.text_version && a.textVersion !== 'voicebox');
    const passage = params.get('passage') ?? 'I.A';
    const options = [...TEXT.point_I.sections.map((s) => [`I.${s.letter}`, `Point I, Section ${s.letter}`]), ...lexicon().filter((l) => l.gloss).map((l) => [`word:${l.word}`, `Name: ${l.word}`])];
    body.innerHTML = `<div class="panel"><h3>Your narration</h3><p>Record your own narration once, or import WAV/MP3/M4A/OGG files you own (including output from any voice tool you are licensed to use). No subscription service is needed. Every file is tied to a passage and to text version <span class="mono">${esc(TEXT.text_version)}</span>.</p>
      <label>Passage</label><select id="pas">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === passage ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <label>Source</label><select id="srcsel"><option value="user_recording">My recording</option><option value="imported_file">Imported file</option><option value="user_owned_voice_clone">My own voice-clone output</option></select>
      <div class="row" style="margin-top:10px"><button id="rec">● Record</button><label class="btn ghost" style="display:inline-flex;align-items:center">Import file<input type="file" id="imp" accept="audio/*" hidden></label></div></div>
      ${stale.length ? `<div class="panel warnbox">${stale.length} recording(s) were made against an earlier text version and will not play automatically.</div>` : ''}
      <div class="panel"><h3>Library</h3>${idx.map((a) => `<div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding:6px 0"><span>${esc(a.passageId)} · ${esc(a.label)} · ${esc(a.source.replace(/_/g, ' '))}${a.textVersion !== TEXT.text_version && a.textVersion !== 'voicebox' ? ' ' + tag('warn', 'older text version') : ''}</span><span><button class="ghost" data-play="${a.id}">Play</button> <button class="ghost" data-del="${a.id}">Delete</button></span></div>`).join('') || '<p class="sub">No audio yet.</p>'}</div>`;
    const mic = new MicRecorder(); let recording = false;
    body.querySelector('#rec')!.addEventListener('click', async (e) => {
      const b = e.target as HTMLElement;
      try { if (!recording) { await mic.start(); recording = true; b.textContent = '■ Stop'; } else { recording = false; b.textContent = '● Record'; const r = await mic.stop(); await lib.add((body.querySelector('#pas') as HTMLSelectElement).value, TEXT.text_version, 'user_recording', r.bytes, r.mime, `recording ${new Date().toLocaleString()}`, r.seconds); toast('Saved'); void renderLibrary(root, params); } }
      catch (er) { toast(`Microphone unavailable: ${(er as Error).message}`); recording = false; b.textContent = '● Record'; }
    });
    body.querySelector('#imp')!.addEventListener('change', async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
      await lib.add((body.querySelector('#pas') as HTMLSelectElement).value, TEXT.text_version, (body.querySelector('#srcsel') as HTMLSelectElement).value as any, new Uint8Array(await f.arrayBuffer()), f.type || 'audio/mpeg', f.name); toast('Imported'); void renderLibrary(root, params); });
    body.querySelectorAll<HTMLElement>('[data-play]').forEach((b) => b.addEventListener('click', async () => { const a = idx.find((x) => x.id === b.dataset.play)!; const u = await lib.url(a); if (u) await audio.playNarration(u); }));
    body.querySelectorAll<HTMLElement>('[data-del]').forEach((b) => b.addEventListener('click', async () => { await lib.remove(b.dataset.del!); void renderLibrary(root, params); }));
  }
}
