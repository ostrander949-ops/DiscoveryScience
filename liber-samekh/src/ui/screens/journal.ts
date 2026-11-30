import { app } from '../../app/state';
import { blankEntry, Journal, JOURNAL_FIELDS, JournalEntry } from '../../journal/store';
import { dictate, isNative } from '../../native/bridge';
import { TEXT } from '../../content/text';
import { listSessions, loadSession } from '../../session/analysis';
import { esc, toast } from '../dom';

export async function renderJournal(root: HTMLElement, params: URLSearchParams) {
  const j = new Journal(app.store);
  const edit = params.get('edit'), isNew = params.get('new'), sid = params.get('session');
  if (edit || isNew) {
    const all = await j.all(); const e: JournalEntry = (edit && all.find((x) => x.id === edit)) || blankEntry(sid);
    if (isNew && sid) { const s = await loadSession(app.store, sid); if (s) { e.passages = s.manifest.historicalSections; e.markers = s.events.filter((v) => v.trial_type === 'user_observation').map((v) => ({ onset_s: v.onset_s, text: v.value })); } }
    root.innerHTML = `<h1>Liber Actionum</h1><p class="sub">Your diary is stored only on this phone. It is never uploaded and is included in an export only if you choose.</p>
      <div class="panel"><label>Date</label><input type="date" id="f-date" value="${esc(e.date)}">
        <label>Passages studied</label><select id="f-passages" multiple size="5">${TEXT.point_I.sections.map((s) => `<option value="I.${s.letter}" ${e.passages.includes(`I.${s.letter}`) ? 'selected' : ''}>Section ${s.letter} ${esc(s.title)}</option>`).join('')}</select>
        ${JOURNAL_FIELDS.map(([k, l, ph]) => `<label for="f-${k}">${esc(l)}</label><div class="row" style="flex-wrap:nowrap"><textarea id="f-${k}" placeholder="${esc(ph)}">${esc(String(e[k] ?? ''))}</textarea>${isNative() ? `<button class="ghost" data-dict="${k}" aria-label="Dictate ${esc(l)}">🎙</button>` : ''}</div>`).join('')}
        <label>Degree of certainty about what you perceived (0 = none, 10 = complete)</label><input type="range" id="f-certainty" min="0" max="10" value="${e.certainty ?? 5}">
        ${e.markers.length ? `<h3>Observations marked during recording</h3>${e.markers.map((m) => `<p><span class="mono">${Math.floor(m.onset_s / 60)}:${String(Math.round(m.onset_s % 60)).padStart(2, '0')}</span> ${esc(m.text)}</p>`).join('')}<p class="sub">These are time-locked to the EEG for later comparison.</p>` : ''}
        <p class="sub">The app does not interpret your entries. Perceived experiences are recorded as your own observations, not as verified communications from any being.</p>
        <div class="row"><button id="save">Save entry</button>${e.sessionId ? `<a class="btn ghost" href="#/lab?tab=report&id=${encodeURIComponent(e.sessionId)}">Session report</a>` : ''}<button class="ghost danger" id="del">Delete</button></div></div>`;
    root.querySelectorAll<HTMLElement>('[data-dict]').forEach((b) => b.addEventListener('click', async () => { try { const t = await dictate(); const ta = root.querySelector(`#f-${b.dataset.dict}`) as HTMLTextAreaElement; ta.value = (ta.value ? ta.value + ' ' : '') + t; } catch (er) { toast(String((er as Error).message)); } }));
    root.querySelector('#save')!.addEventListener('click', async () => {
      for (const [k] of JOURNAL_FIELDS) (e as any)[k] = (root.querySelector(`#f-${k}`) as HTMLTextAreaElement).value;
      e.date = (root.querySelector('#f-date') as HTMLInputElement).value; e.certainty = Number((root.querySelector('#f-certainty') as HTMLInputElement).value);
      e.passages = [...(root.querySelector('#f-passages') as HTMLSelectElement).selectedOptions].map((o) => o.value);
      await j.save(e); toast('Saved'); location.hash = '#/journal';
    });
    root.querySelector('#del')!.addEventListener('click', async () => { if (confirm('Delete this entry?')) { await j.remove(e.id); location.hash = '#/journal'; } });
    return;
  }
  const all = await j.all();
  const sessions = await listSessions(app.store);
  const byS = new Map(all.filter((e) => e.sessionId).map((e) => [e.sessionId!, e]));
  type Row = { t: string; html: string };
  const rows: Row[] = [
    ...sessions.map((m) => { const e = byS.get(m.sessionId); const rite = m.protocolId.startsWith('rite-');
      return { t: m.startedUtc, html: `<article class="log-card"><div class="log-top"><span class="eyebrow">${rite ? 'Rite' : 'Recording'}</span><time>${esc(new Date(m.startedUtc).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</time></div>
        <h3>${esc(m.protocolTitle)}${m.simulated ? ' <span class="tag sim">simulated</span>' : ''}</h3>
        ${e ? `<p>${esc((e.imagery || e.experiences || e.thoughts || e.insights || e.intention || '').slice(0, 220))}</p>` : '<p class="sub">No notes yet.</p>'}
        <div class="row">${rite ? `<a class="btn small" href="#/journey?id=${encodeURIComponent(m.sessionId)}">Journey</a>` : `<a class="btn small" href="#/lab?tab=report&id=${encodeURIComponent(m.sessionId)}">Report</a>`}${e ? `<a class="btn ghost small" href="#/journal?edit=${e.id}">Notes</a>` : `<a class="btn ghost small" href="#/journal?new=1&session=${encodeURIComponent(m.sessionId)}">Add notes</a>`}</div></article>` }; }),
    ...all.filter((e) => !e.sessionId || !sessions.some((m) => m.sessionId === e.sessionId)).map((e) => ({ t: e.createdUtc, html: `<article class="log-card"><div class="log-top"><span class="eyebrow">Note</span><time>${esc(e.date)}</time></div><p>${esc((e.intention || e.thoughts || e.experiences || '').slice(0, 260))}</p><a class="btn ghost small" href="#/journal?edit=${e.id}">Open</a></article>` })),
  ].sort((a, b) => b.t.localeCompare(a.t));
  root.innerHTML = `<header class="j-head"><span class="eyebrow">Liber Actionum</span><h1>Your journal</h1><p class="sub">Every rite and recording, with what you noticed. Kept privately on this phone.</p></header>
    <button id="new" class="ghost">New note</button><div class="log">${rows.map((r) => r.html).join('') || '<p class="sub">Nothing yet. Begin the rite from the Practice tab.</p>'}</div>`;
  root.querySelector('#new')!.addEventListener('click', () => { location.hash = '#/journal?new=1'; });
}
