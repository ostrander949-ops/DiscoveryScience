import { app } from '../../app/state';
import { audio } from '../../audio/engine';
import { AudioLibrary } from '../../audio/library';
import { boleskineBearing, cardinal, signedDiff } from '../../compass/geo';
import { headingService, HeadingState } from '../../compass/heading';
import { TEXT } from '../../content/text';
import type { WindowFeatures } from '../../dsp/analyzer';
import { SYMBOLS, toSvg } from '../../geometry/symbols';
import type { PracticeState } from '../../practice/runner';
import { narrationText, passageText, type RiteStep } from '../../practice/rite';
import { speak, stopSpeaking } from '../../native/bridge';
import { esc, tag, toast } from '../dom';
import { feedbackValue } from '../feedback';
import { summaryFor } from '../sessions';
import { bindTextInteractions } from './liber';
import { circleSvg, groundingScreen } from './chamber';
import { point1Html, point2Html, point2 } from '../textview';

const MODERN_NOTE: Record<string, string> = {
  contemplate: 'Liber Samekh prescribes no pauses between sections. This timed contemplation is added so you can absorb each section, and so the EEG has a quiet moment to measure.',
  stillness: 'Not part of the historical text: a quiet minute that becomes your personal EEG reference.',
  return: 'Not part of the historical text: a gentle return before you get up.', close: 'The end of the guided practice.',
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Full-screen guided player for the rite. */
export function renderRite(root: HTMLElement) {
  const p = app.practice;
  if (!p) { location.hash = '#/'; return; }
  document.body.classList.add('immersive');
  let heading: HeadingState = headingService.state; const recent: WindowFeatures[] = []; let fb: number | null = null; let fbReason = '';
  const bol = app.location ? boleskineBearing(app.location.lat, app.location.lon) : null;

  root.innerHTML = `<div class="rite">
    <header class="rite-top"><button class="icon" id="x" aria-label="End">✕</button><div class="segs" id="segs">${p.steps.map((s) => `<i style="--c:${s.colour}"></i>`).join('')}</div><span class="count" id="count"></span></header><div class="rite-tools"><button class="ground" id="ground">Ground &amp; exit</button></div>
    <div class="rite-stage" id="stage"></div>
    <div class="rite-head"><div class="rite-sub" id="sub"></div><h1 class="rite-title" id="title"></h1><div class="rite-timer" id="timer"></div></div>
    <div class="rite-turn" id="turn" hidden></div>
    <div class="rite-body" id="body"></div>
    <footer class="rite-bar"><button class="ghost" id="back">Back</button><button class="ghost" id="pause">Pause</button><button id="next">Continue</button></footer>
  </div>`;
  bindTextInteractions(root);
  const $ = (id: string) => root.querySelector('#' + id) as HTMLElement;

  const stage = (st: RiteStep, s: PracticeState) => {
    const closedEyes = st.eyes === 'closed';
    const ring = fb !== null && st.feedback ? `<circle r="${0.55 + 0.12 * fb}" fill="none" stroke="#8064BC" stroke-width="0.012" opacity="${0.25 + 0.5 * fb}"/>` : '';
    if (st.section && (st.kind === 'read' || st.kind === 'contemplate')) {
      const active = st.kind === 'read' ? st.section : st.section;
      $('stage').innerHTML = `<div class="stage-circle ${closedEyes ? 'dim' : ''}">${circleSvg({ heading: heading.heading, active, boleskine: bol?.bearing ?? null, feedback: st.feedback ? fb : null, colour: true, reduced: app.settings.reducedMotion })}</div>`;
    } else {
      const prog = s.stepRemaining !== null && st.seconds ? 1 - s.stepRemaining / st.seconds : 0;
      const C = 2 * Math.PI * 0.8;
      $('stage').innerHTML = `<svg class="stage-orb ${app.settings.reducedMotion ? '' : 'breathe'}" viewBox="-1 -1 2 2" aria-hidden="true">
        <defs><radialGradient id="og"><stop offset="0" stop-color="${st.colour}" stop-opacity=".55"/><stop offset="1" stop-color="${st.colour}" stop-opacity="0"/></radialGradient></defs>
        <circle r="0.62" fill="url(#og)"/>${ring}<circle r="0.8" fill="none" stroke="rgba(199,165,104,.2)" stroke-width="0.012"/>
        ${st.seconds ? `<circle r="0.8" fill="none" stroke="${st.colour}" stroke-width="0.02" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - prog)}" transform="rotate(-90)" stroke-linecap="round"/>` : ''}</svg>`;
    }
  };

  const facingText = (st: RiteStep) => {
    if (!st.facing) return '';
    const h = heading.heading; let target: number | null = st.facing.bearing; if (st.facing.boleskine) target = bol?.bearing ?? null;
    let delta = '';
    if (target !== null && h !== null) { const d = signedDiff(target, h); delta = Math.abs(d) < 12 ? ' — you are facing it' : ` — turn ${d > 0 ? 'right' : 'left'} ${Math.abs(Math.round(d))}°`; }
    const where = st.facing.boleskine ? (bol?.bearing != null ? `Boleskine lies ${Math.round(bol.bearing)}° (${cardinal(bol.bearing)})` : 'Set your location in Settings to find the direction of Boleskine') : h === null && target !== null ? 'Use the compass or your sense of the room' : '';
    return `<b>${esc(st.facing.label)}</b>${where ? ` · ${esc(where)}` : ''}${esc(delta)}`;
  };

  const renderStep = (st: RiteStep) => {
    root.querySelector('.rite')!.classList.toggle('eyes-closed', st.eyes === 'closed');
    $('sub').textContent = st.subtitle; $('title').textContent = st.title;
    const turnEl = $('turn'); const ft = facingText(st);
    turnEl.hidden = !(st.turn || ft); turnEl.innerHTML = `${st.turn ? `<div class="turn-move">${esc(st.turn)}</div>` : ''}${ft ? `<div class="turn-face" id="face">${ft}</div>` : ''}`;
    const sym = st.symbol ? SYMBOLS.find((x) => x.id === st.symbol) : null;
    const sec = st.passage ? TEXT.point_I.sections.find((x) => x.letter === st.passage) : null;
    const comm = st.passage ? point2(st.passage) : null;
    $('body').innerHTML = `
      <ol class="guide">${st.guidance.map((g) => `<li>${esc(g)}</li>`).join('')}</ol>
      ${st.conception && st.kind === 'contemplate' ? `<blockquote class="conception">${esc(st.conception)}<cite>Liber Samekh, Point I, Section ${esc(st.section.slice(2))}</cite></blockquote>` : ''}
      ${sym ? `<details class="figure"><summary>The figure for this quarter</summary><div class="fig">${toSvg(sym, { size: 260, labels: true })}</div><p class="sub">${esc(sym.title)}. ${esc(sym.unresolved ? 'Stroke order: ' + sym.unresolved : '')}</p></details>` : ''}
      ${sec ? `<div class="passage"><div class="row" style="justify-content:space-between;align-items:center"><span class="passage-label">The words · Section ${esc(sec.letter)}</span><button class="ghost small" id="aloud">${p.speaking ? 'Stop reading aloud' : 'I’m reading aloud'}</button></div>${point1Html(sec).replace(/<h2>.*?<\/h2>/, '').replace(/<div class="notes">[\s\S]*$/, '</div>')}</div>` : ''}
      ${st.kind === 'stillness' || st.kind === 'union' || st.kind === 'contemplate' ? `<p class="fb-note" id="fbnote"></p>` : ''}
      ${st.crowley ? `<details class="why"><summary>What Crowley wrote</summary><blockquote>“${esc(st.crowley.text)}”<cite>${esc(st.crowley.ref)}</cite></blockquote>${tag('author_commentary', "Author's commentary")} ${st.historical ? '' : tag('modern_digital_adaptation', 'This step is a modern addition')}
        ${comm ? `<details class="deeper"><summary>Read the full commentary</summary>${point2Html(comm, 'II')}</details>` : ''}</details>` : st.historical ? '' : `<p class="sub">${tag('modern_digital_adaptation', 'Modern addition')} ${esc(MODERN_NOTE[st.kind] ?? 'This step is not part of the historical text.')}</p>`}
      ${st.kind === 'close' ? `<div class="done"><p>${p.rec ? 'Your EEG has been saved.' : 'This rite was practised without a headset.'}</p><div class="actions"><button id="tojournal">Write what you noticed</button>${p.rec ? '<button class="ghost" id="tojourney">See your journey</button>' : ''}<button class="ghost" id="home">Return home</button></div></div>` : ''}`;
    $('aloud')?.addEventListener('click', () => { p.setSpeaking(!p.speaking); toast(p.speaking ? 'Speech marked: this part of the EEG is flagged' : 'Speech ended'); ($('aloud') as HTMLElement).textContent = p.speaking ? 'Stop reading aloud' : 'I’m reading aloud'; });
    if (st.kind === 'close') {
      void finish(false).then((id) => {
        $('tojournal')?.addEventListener('click', () => { location.hash = `#/journal?new=1${id ? '&session=' + encodeURIComponent(id) : ''}`; });
        $('tojourney')?.addEventListener('click', () => { location.hash = `#/journey?id=${encodeURIComponent(id ?? '')}`; });
        $('home')?.addEventListener('click', () => { location.hash = '#/'; });
      });
    }
    void narrate(st);
  };

  let narrToken = 0;
  const narrate = async (st: RiteStep) => {
    const token = ++narrToken; await stopSpeaking(); audio.stopNarration();
    const mode = app.settings.narration;
    if (mode === 'none') return;
    if (mode === 'voicebox' && app.voicebox.configured()) {
      const vb = app.voicebox; const nextStep = p.steps[p.index + 1];
      try {
        const guide = await vb.get(narrationText(st), st.title);
        if (token !== narrToken || !guide) return;
        // prepare the following step while this one plays
        if (nextStep) void vb.get(narrationText(nextStep), nextStep.title).catch(() => undefined);
        const passage = st.passage && app.settings.voiceboxReadPassages ? passageText(st.passage) : '';
        const passageUrl = passage ? vb.get(passage, `Section ${st.passage}`) : null;
        await audio.playNarration(guide, async () => {
          if (!passageUrl || token !== narrToken) return;
          const u = await passageUrl.catch(() => null); if (u && token === narrToken) void audio.playNarration(u);
        });
      } catch (e) {
        if (token !== narrToken) return;
        toast(`Voicebox unavailable (${String((e as Error).message ?? e).slice(0, 80)}). Using the phone's voice for now.`);
        void speak(narrationText(st), app.settings.ttsRate);
      }
      return;
    }
    const lib = new AudioLibrary(app.store);
    const rec = st.passage ? (await lib.forPassage(`I.${st.passage}`, TEXT.text_version))[0] : null;
    if (rec && mode === 'recorded') { const u = await lib.url(rec); if (u) { void audio.playNarration(u); return; } }
    void speak(narrationText(st), app.settings.ttsRate);
  };

  const update = (s: PracticeState) => {
    const st = s.step;
    $('count').textContent = `${s.index + 1} / ${s.total}`;
    root.querySelectorAll('#segs i').forEach((el, i) => { el.classList.toggle('done', i < s.index); el.classList.toggle('now', i === s.index); });
    $('timer').textContent = s.stepRemaining !== null ? mmss(s.stepRemaining) : st.kind === 'read' ? 'at your own pace' : '';
    ($('pause') as HTMLButtonElement).textContent = s.paused ? 'Resume' : 'Pause';
    ($('back') as HTMLButtonElement).disabled = s.index === 0 || s.finished;
    const nx = $('next') as HTMLButtonElement; nx.hidden = s.finished; nx.textContent = st.seconds ? 'Skip' : st.kind === 'read' ? 'I have finished' : 'Continue';
    nx.classList.toggle('ghost', !!st.seconds);
    ($('pause') as HTMLButtonElement).hidden = s.finished;
    stage(st, s);
    const face = root.querySelector('#face'); if (face) face.innerHTML = facingText(st);
    const fn = root.querySelector('#fbnote'); if (fn) fn.textContent = !p.rec ? 'No headset connected — simply practise.' : st.feedback ? (fb === null ? (fbReason ? `Feedback resting — ${fbReason}. It returns on its own.` : 'Neurofeedback starts after the first few seconds of signal.') : 'The violet ring follows your chosen measure (Settings). It is physiology only — nothing to chase.') : 'Recording your EEG.';
  };

  const onWindow = (w: WindowFeatures) => {
    recent.push(w); if (recent.length > 30) recent.shift();
    const st = p.step; if (!st.feedback) { fb = null; audio.feedback(null); return; }
    const v = feedbackValue(w, recent, app.settings.feedbackVariable); fb = v.value; fbReason = v.reason;
    if (app.settings.feedbackTone) audio.feedback(fb); else audio.feedback(null);
  };

  let finished = false; let finishedId: string | null = null;
  const finish = async (early: boolean, why = ''): Promise<string | null> => {
    if (finished) return finishedId; finished = true;
    audio.stopFeedback(); audio.stopAmbient(); audio.stopEnvironment(); await stopSpeaking();
    const id = await app.endPractice(early ? why || 'ended early' : '');
    if (id) await summaryFor(id, true).catch(() => null);
    finishedId = id; return id;
  };
  const leave = () => { document.body.classList.remove('immersive'); };

  const uStep = p.events.on('step', ({ from, to }) => { if (from && from.eyes !== to.eyes || (from?.seconds && from.kind !== 'read')) audio.cue(to.eyes === 'open' ? 'phase' : 'soft'); renderStep(to); });
  const uState = p.events.on('state', update);
  const uW = app.events.on('window', onWindow);
  const uH = headingService.events.on('heading', (h) => { heading = h; const st = p.step; if (st.section) stage(st, p.state()); const face = root.querySelector('#face'); if (face) face.innerHTML = facingText(st); });
  void headingService.start().catch(() => undefined);

  $('next').addEventListener('click', () => p.continue());
  $('back').addEventListener('click', () => p.back());
  $('pause').addEventListener('click', () => (p.state().paused ? p.resume() : p.pause()));
  $('x').addEventListener('click', async () => {
    if (p.finished) { location.hash = '#/'; return; }
    if (!confirm('End the rite now? Everything recorded so far is kept.')) return;
    const id = await finish(true); location.hash = id ? `#/journey?id=${encodeURIComponent(id)}` : '#/';
  });
  $('ground').addEventListener('click', async () => { p.rec?.mark('grounding_exit', 'user chose grounding exit', 'user'); await finish(true, 'grounding exit'); location.hash = '#/'; groundingScreen(); });

  renderStep(p.step); update(p.state());
  return () => { uStep(); uState(); uW(); uH(); leave(); void stopSpeaking(); };
}
