import { app } from '../../app/state';
import { fmt, hms } from '../../core/util';
import { journeyOf, StepSummary } from '../../practice/journey';
import { buildRite } from '../../practice/rite';
import { analyzeSession, loadSession } from '../../session/analysis';
import { Journal } from '../../journal/store';
import { BAND_COLOURS, lineChart } from '../charts';
import { esc, tag } from '../dom';
import { summaryFor } from '../sessions';

const STEP_COLOUR = new Map(buildRite('full').map((s) => [s.id, s.colour]));
type Metric = 'alphaZ' | 'thetaZ' | 'gammaZ';
const METRIC_LABEL: Record<Metric, string> = { alphaZ: 'Alpha', thetaZ: 'Theta', gammaZ: 'Low gamma (artifact-controlled)' };

/** Journey report: the EEG of a guided rite, step by step. */
export async function renderJourney(root: HTMLElement, params: URLSearchParams) {
  const id = params.get('id') ?? '';
  const s = await loadSession(app.store, id);
  if (!s) { root.innerHTML = '<div class="panel"><p>This journey could not be found.</p><p><a href="#/journal">Back to your journal</a></p></div>'; return; }
  const sum = (await summaryFor(id, true))!; analyzeSession(s, null, app.settings.zThreshold);
  const j = journeyOf(s); const m = s.manifest;
  const entry = (await new Journal(app.store).forSession(id))[0];
  let metric: Metric = 'alphaZ';
  root.innerHTML = `
    ${m.simulated ? '<div class="banner-sim">Simulated headset — these numbers come from the built-in simulator, not your brain.</div>' : ''}
    <header class="j-head"><span class="eyebrow">Journey</span><h1>${esc(new Date(m.startedUtc).toLocaleString([], { dateStyle: 'full', timeStyle: 'short' }))}</h1>
      <p class="sub">${esc(m.protocolTitle)} · ${hms(m.durationSec)} · recording quality <b>${sum.qualityScore.value}</b>/100 · ${sum.windows.valid} of ${sum.windows.total} windows clean</p></header>
    <section class="panel"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Your path through the rite</h3>
      <div class="seg-toggle" role="tablist">${(Object.keys(METRIC_LABEL) as Metric[]).map((k) => `<button class="ghost small ${k === metric ? 'active' : ''}" data-m="${k}">${METRIC_LABEL[k].split(' ')[0]}</button>`).join('')}</div></div>
      <p class="sub" id="mlabel"></p><div class="path" id="path"></div><div id="detail" class="step-detail"><p class="sub">Tap a step to see its numbers.</p></div></section>
    <section class="panel"><h3>What stood out</h3>${j.highlights.map((h) => `<p>• ${esc(h)}</p>`).join('') || '<p class="sub">Nothing to highlight.</p>'}
      <p class="sub">Z compares each moment with your own stillness at the start (0 = same as baseline; ±2 = unusually high/low for you). These are descriptions of physiology, not measures of attainment or contact, and a single session cannot show cause and effect.</p></section>
    <section class="panel"><h3>Across the whole rite</h3><p class="sub">Seconds from the start. Shaded bands are the contemplations.</p><canvas class="chart tall" id="zt"></canvas></section>
    <section class="panel"><h3>Your notes</h3>${entry ? `<p>${esc((entry.imagery || entry.experiences || entry.thoughts || entry.insights || '').slice(0, 400)) || '<span class="sub">(empty entry)</span>'}</p><a href="#/journal?edit=${entry.id}">Open entry</a>` : `<p class="sub">No journal entry yet.</p><a class="btn ghost" href="#/journal?new=1&session=${encodeURIComponent(id)}">Write what you noticed</a>`}</section>
    <div class="actions"><a class="btn ghost" href="#/lab?tab=report&id=${encodeURIComponent(id)}">Full research report &amp; exports</a><a class="btn ghost" href="#/journal">All journeys</a></div>`;
  const drawPath = () => {
    const steps = j.steps.filter((x) => x.windows > 0 || x.phase === 'reading');
    const vals = steps.map((x) => x[metric]);
    const maxAbs = Math.max(2, ...vals.filter((v): v is number => v !== null).map(Math.abs));
    (root.querySelector('#mlabel') as HTMLElement).textContent = `${METRIC_LABEL[metric]} — mean z per step against your baseline. Hollow bars: not enough clean signal.`;
    (root.querySelector('#path') as HTMLElement).innerHTML = steps.map((x, i) => {
      const v = x[metric]; const h = v === null ? 8 : Math.max(4, (Math.abs(v) / maxAbs) * 46);
      const col = STEP_COLOUR.get(x.id) ?? '#C7A568';
      return `<button class="bar ${v === null ? 'empty' : ''} ${v !== null && v < 0 ? 'neg' : ''}" data-i="${i}" style="--h:${h}px;--c:${col}" title="${esc(x.title)}" aria-label="${esc(x.title)}"><span></span><em>${esc(x.phase === 'reading' ? x.section.slice(2) : x.id === 'union' ? '∞' : x.id.startsWith('stillness') ? '·' : '')}</em></button>`;
    }).join('');
    root.querySelectorAll<HTMLElement>('.bar').forEach((b) => b.addEventListener('click', () => { root.querySelectorAll('.bar').forEach((x) => x.classList.toggle('sel', x === b)); detail(steps[Number(b.dataset.i)]); }));
  };
  const detail = (x: StepSummary) => {
    (root.querySelector('#detail') as HTMLElement).innerHTML = `<h4>${esc(x.title)}</h4><p class="sub">${hms(x.seconds)}${x.visits > 1 ? ` · visited ${x.visits}×` : ''}${x.spoken ? ' · read aloud (speech flagged)' : ''} · ${x.validWindows}/${x.windows} clean windows</p>
      <div class="grid">${(['alphaZ', 'thetaZ', 'betaZ', 'gammaZ'] as const).map((k) => `<div class="stat"><div class="k">${k.replace('Z', '')} z</div><div class="v">${x[k] === null ? '—' : fmt(x[k], 2)}</div></div>`).join('')}<div class="stat"><div class="k">alpha share</div><div class="v">${x.alphaRel === null ? '—' : fmt(100 * x.alphaRel, 1) + '%'}</div></div></div>`;
  };
  root.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => b.addEventListener('click', () => { metric = b.dataset.m as Metric; root.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('active', x === b)); drawPath(); }));
  drawPath();
  const w = s.windows, x = w.map((v) => v.elapsedCenter);
  const shade = j.steps.filter((st) => st.phase === 'section_contemplation' || st.phase === 'contemplation').map((st) => ({ from: st.startSec, to: st.endSec, colour: 'rgba(128,100,188,.12)' }));
  lineChart(root.querySelector('#zt') as HTMLCanvasElement, x, (['alpha', 'theta', 'gamma'] as const).map((b) => ({ label: `${b} z`, values: w.map((v) => v.z[b] ?? null), colour: BAND_COLOURS[b] })), { hLines: [0, 2], shade });
  void tag;
}
