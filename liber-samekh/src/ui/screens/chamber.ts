import { app, RunnerState } from '../../app/state';
import { audio } from '../../audio/engine';
import { AudioLibrary } from '../../audio/library';
import { boleskineBearing, cardinal, signedDiff, STATIONS, normDeg } from '../../compass/geo';
import { headingService, HeadingState } from '../../compass/heading';
import { fmt, hms } from '../../core/util';
import { PENTA, polar } from '../../geometry/symbols';
import { TEXT, stripMarkers } from '../../content/text';
import { PROTOCOLS, protocolById, SECULAR_TEXT } from '../../session/protocols';
import { speak, stopSpeaking } from '../../native/bridge';
import type { WindowFeatures } from '../../dsp/analyzer';
import { esc, tag, toast } from '../dom';
import { point1Html, point2Html, point2 } from '../textview';
import { bindTextInteractions } from './liber';
import { feedbackValue } from '../feedback';
import { summaryFor } from '../sessions';

const SECTIONS = TEXT.point_I.sections;

/** The circle, rotated so that its East lies at the real East when a heading is known. */
export function circleSvg(o: { heading: number | null; active: string; boleskine: number | null; feedback: number | null; arcFrom?: number; arcProgress?: number; colour: boolean; reduced: boolean }) {
  const rot = o.heading === null ? 0 : -o.heading;
  const q = STATIONS.slice(0, 4);
  const act = STATIONS.find((s) => s.section === o.active);
  const quarter = q.map((s) => { const p = polar(0.8, s.bearing!), on = act?.section === s.section; const c = o.colour ? s.colour : '#C7A568';
    return `<g><line x1="0" y1="0" x2="${p[0]}" y2="${p[1]}" stroke="${c}" stroke-width="${on ? 0.02 : 0.006}" opacity="${on ? 1 : 0.5}"/>
      <circle cx="${p[0]}" cy="${p[1]}" r="${on ? 0.09 : 0.05}" fill="${on ? c : 'none'}" stroke="${c}" stroke-width="0.012" opacity="${on ? 0.95 : 0.7}"/>
      <text x="${polar(0.94, s.bearing!)[0]}" y="${polar(0.94, s.bearing!)[1] + 0.03}" text-anchor="middle" font-size="0.08" fill="${c}" transform="rotate(${-rot} ${polar(0.94, s.bearing!)[0]} ${polar(0.94, s.bearing!)[1]})">${cardinal(s.bearing!)}</text></g>`; }).join('');
  let arc = '';
  if (o.arcFrom !== undefined && o.arcProgress !== undefined) {
    const pts = Array.from({ length: 61 }, (_, k) => polar(0.7, o.arcFrom! - 270 * o.arcProgress! * (k / 60)));
    arc = `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#EACB70" stroke-width="0.012" stroke-dasharray="0.03 0.02"/>`;
  }
  const spirit = act?.element === 'Spirit';
  const star = [0, 2, 4, 1, 3, 0].map((i) => PENTA[i]).map((p) => `${p[0] * 0.3},${p[1] * 0.3}`).join(' ');
  const bol = o.boleskine !== null ? (() => { const p = polar(1.0, o.boleskine!); return `<g><line x1="${polar(0.86, o.boleskine!)[0]}" y1="${polar(0.86, o.boleskine!)[1]}" x2="${p[0]}" y2="${p[1]}" stroke="#E8D9BB" stroke-width="0.01"/><text x="${polar(1.1, o.boleskine!)[0]}" y="${polar(1.1, o.boleskine!)[1]}" font-size="0.055" fill="#E8D9BB" text-anchor="middle" transform="rotate(${-rot} ${polar(1.1, o.boleskine!)[0]} ${polar(1.1, o.boleskine!)[1]})">Boleskine</text></g>`; })() : '';
  const fb = o.feedback === null ? '' : `<circle r="${0.45 + 0.1 * o.feedback}" fill="none" stroke="#8064BC" stroke-width="0.006" opacity="${0.15 + 0.35 * o.feedback}"/>`;
  return `<svg viewBox="-1.2 -1.2 2.4 2.4" role="img" aria-label="Circle of the rite"><g transform="rotate(${rot})" style="${o.reduced ? '' : 'transition:transform .3s linear'}">
    <circle r="1" fill="none" stroke="#C7A568" stroke-width="0.012"/><circle r="0.86" fill="none" stroke="#C7A568" stroke-width="0.004"/>
    ${Array.from({ length: 36 }, (_, i) => { const a = polar(1, i * 10), b = polar(i % 9 === 0 ? 0.9 : 0.96, i * 10); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#C7A568" stroke-width="0.004"/>`; }).join('')}
    ${quarter}${arc}${bol}${fb}</g>
    <rect x="-0.06" y="-0.06" width="0.12" height="0.12" fill="none" stroke="#EACB70" stroke-width="0.012"/>
    ${spirit ? `<polygon points="${star}" fill="none" stroke="#8064BC" stroke-width="0.016"/>${act!.vertical === 'up' ? '<line x1="0" y1="-0.06" x2="0" y2="-0.55" stroke="#8064BC" stroke-width="0.012"/><polygon points="0,-0.6 -0.03,-0.53 0.03,-0.53" fill="#8064BC"/>' : ''}` : ''}</svg>`;
}
export function compassSvg(h: HeadingState) {
  const rot = h.heading === null ? 0 : -h.heading;
  return `<svg viewBox="-1 -1 2 2" aria-label="Compass"><circle r="0.95" fill="rgba(5,5,9,.7)" stroke="#C7A568" stroke-width="0.04"/><g transform="rotate(${rot})"><polygon points="0,-0.8 0.12,0 -0.12,0" fill="#C8402E"/><polygon points="0,0.8 0.12,0 -0.12,0" fill="#E8D9BB"/><text y="-0.55" x="0" font-size="0.3" text-anchor="middle" fill="#E8D9BB" transform="rotate(${-rot} 0 -0.62)">N</text></g></svg>`;
}

export function renderChamber(root: HTMLElement, params: URLSearchParams) {
  const mode = params.get('mode') ?? 'historical';
  root.innerHTML = `<h1>Ceremonial Chamber</h1>
    <div class="seclist"><button class="ghost ${mode === 'historical' ? 'active' : ''}" data-mode="historical">Historical mode</button><button class="ghost ${mode === 'contemplative' ? 'active' : ''}" data-mode="contemplative">Contemplative mode</button></div><div id="body"></div>`;
  root.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/chamber?mode=${b.dataset.mode}`; }));
  const body = root.querySelector('#body') as HTMLElement;
  return mode === 'contemplative' ? contemplative(body, params) : historical(body, params);
}

function historical(body: HTMLElement, params: URLSearchParams) {
  let idx = Math.max(0, SECTIONS.findIndex((s) => s.letter === (params.get('s') ?? 'A')));
  let heading: HeadingState = headingService.state; let arc: { from: number; t0: number } | null = null; let raf = 0;
  const bol = app.location ? boleskineBearing(app.location.lat, app.location.lon) : null;
  body.innerHTML = `<div class="panel"><p>An interactive sequential edition of the original ritual and Crowley's commentary. Each section shows the orientation, colour and figures Point II prescribes for it. ${tag('primary_text', 'Primary text')} ${tag('author_commentary', 'Commentary')}</p>
      <div class="seclist">${SECTIONS.map((s, i) => `<button class="ghost" data-i="${i}">${s.letter}</button>`).join('')}</div></div>
    <div class="chamber" id="stage"><div id="circle"></div><div class="compass-mini" id="compass"></div><div class="overlay-eeg" id="eeg"></div></div>
    <div class="panel" id="orient"></div>
    <div class="row"><button class="ghost" id="prev">← Previous</button><button id="next">Next section →</button><button class="ghost" id="narrate">Narrate</button><button class="ghost" id="full">Full-screen text</button><button class="ghost" id="cal">Calibrate compass</button><label class="inline"><input type="checkbox" id="ar"> Camera view (AR)</label></div>
    <div class="panel" id="text"></div><div class="panel" id="comm"></div>`;
  bindTextInteractions(body);
  const draw = () => {
    const s = SECTIONS[idx]; const act = `I.${s.letter}`; let prog: number | undefined;
    if (arc) { prog = Math.min(1, (performance.now() - arc.t0) / (app.settings.reducedMotion ? 1 : 3500)); if (prog >= 1) arc = null; }
    (body.querySelector('#circle') as HTMLElement).innerHTML = circleSvg({ heading: heading.heading, active: act, boleskine: bol?.bearing ?? null, feedback: null, arcFrom: arc?.from, arcProgress: prog, colour: app.settings.colourCorrespondences, reduced: app.settings.reducedMotion });
    (body.querySelector('#compass') as HTMLElement).innerHTML = compassSvg(heading);
    if (arc) raf = requestAnimationFrame(draw);
  };
  const orient = () => {
    const s = SECTIONS[idx], st = STATIONS.find((x) => x.section === `I.${s.letter}`);
    const h = heading.heading; let turn = '';
    if (st?.bearing !== undefined && st.bearing !== null && h !== null) { const d = signedDiff(st.bearing, h); turn = Math.abs(d) < 10 ? 'You are facing the quarter.' : `Turn ${d > 0 ? 'right' : 'left'} ${Math.abs(Math.round(d))}°.`; }
    if (st?.vertical && bol?.bearing != null && h !== null) { const d = signedDiff(bol.bearing, h); turn = Math.abs(d) < 10 ? 'You are facing Boleskine.' : `Boleskine: turn ${d > 0 ? 'right' : 'left'} ${Math.abs(Math.round(d))}°.`; }
    (body.querySelector('#orient') as HTMLElement).innerHTML = `<div class="row" style="justify-content:space-between"><b>${st ? esc(st.label) : s.letter === 'A' || s.letter === 'Aa' ? 'In the circle, on the square of Tiphereth (II.A) — no quarter is assigned to the Oath' : s.letter === 'Gg' ? 'Withdrawn into the body (II.Gg) — no quarter' : 'No direction is assigned to this section in Point II'}</b>
      <span class="mono">${h === null ? 'heading —' : `${Math.round(h)}° ${cardinal(h)} (${esc(heading.reference)})`} · ${esc(heading.quality)}</span></div>
      <p>${esc(turn)}</p>
      <p class="sub">${bol?.bearing != null ? `Direction of Boleskine (the Kiblah of II.B): ${fmt(bol.bearing, 1)}° true, ${Math.round(bol.km).toLocaleString()} km, great-circle initial bearing. The Sign of the Enterer is given on passing it.` : 'Set your location (Settings) to show the direction of Boleskine.'}
      ${heading.declination !== null ? ` · Magnetic declination ${fmt(heading.declination, 1)}° applied.` : ' · True north needs location; until then the compass shows magnetic north.'}</p>
      <div class="row"><button class="ghost" id="facing">I am facing this quarter now (manual)</button><button class="ghost" id="clear">Use sensor</button></div>`;
    body.querySelector('#facing')?.addEventListener('click', () => { const b = st?.bearing ?? bol?.bearing; if (b != null) { headingService.setManualFacing(b); toast('Manual orientation set'); } });
    body.querySelector('#clear')?.addEventListener('click', () => headingService.clearManual());
  };
  const show = (i: number, animate = true) => {
    const from = SECTIONS[idx]; idx = Math.max(0, Math.min(SECTIONS.length - 1, i)); const s = SECTIONS[idx];
    const fromSt = STATIONS.find((x) => x.section === `I.${from.letter}`), toSt = STATIONS.find((x) => x.section === `I.${s.letter}`);
    if (animate && fromSt?.bearing != null && toSt?.bearing != null && normDeg(fromSt.bearing - 270) === toSt.bearing) arc = { from: fromSt.bearing, t0: performance.now() };
    (body.querySelector('#text') as HTMLElement).innerHTML = point1Html(s);
    const c = point2(s.letter); (body.querySelector('#comm') as HTMLElement).innerHTML = c ? `<details ${s.letter === 'B' ? 'open' : ''}><summary>Point II commentary on ${s.letter}</summary>${point2Html(c, 'II')}</details>` : '';
    body.querySelectorAll<HTMLElement>('[data-i]').forEach((b) => b.classList.toggle('active', Number(b.dataset.i) === idx));
    if (arc) toast('Widdershins: three-quarters of the circle to the next quarter (II.B)');
    orient(); draw(); if (app.settings.narration !== 'none') void narrate();
  };
  const narrate = async () => {
    const s = SECTIONS[idx]; const lib = new AudioLibrary(app.store); const rec = (await lib.forPassage(`I.${s.letter}`, TEXT.text_version))[0];
    if (rec && app.settings.narration === 'recorded') { const u = await lib.url(rec); if (u) await audio.playNarration(u); return; }
    if (app.settings.narration === 'tts' || !rec) { await stopSpeaking(); void speak(s.items.map((it) => stripMarkers(it.text ?? `${it.name}. ${it.gloss}`)).join(' '), app.settings.ttsRate); if (!rec && app.settings.narration === 'recorded') toast('No recording for this passage yet; using device text-to-speech.'); }
  };
  body.querySelectorAll<HTMLElement>('[data-i]').forEach((b) => b.addEventListener('click', () => show(Number(b.dataset.i))));
  body.querySelector('#prev')!.addEventListener('click', () => show(idx - 1, false));
  body.querySelector('#next')!.addEventListener('click', () => show(idx + 1));
  body.querySelector('#narrate')!.addEventListener('click', () => void narrate());
  body.querySelector('#cal')!.addEventListener('click', () => void headingService.calibrate());
  body.querySelector('#full')!.addEventListener('click', () => { const f = document.createElement('div'); f.className = 'fullscreen'; f.innerHTML = `<button class="ghost" data-x>Close</button>${point1Html(SECTIONS[idx])}`; bindTextInteractions(f); document.body.appendChild(f); f.querySelector('[data-x]')!.addEventListener('click', () => f.remove()); });
  let cam: MediaStream | null = null;
  body.querySelector('#ar')!.addEventListener('change', async (e) => {
    const on = (e.target as HTMLInputElement).checked, stage = body.querySelector('#stage') as HTMLElement;
    if (on) { try { cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); const v = document.createElement('video'); v.id = 'camv'; v.autoplay = true; v.muted = true; v.playsInline = true; v.srcObject = cam; v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:14px;opacity:.55'; stage.prepend(v); } catch { toast('Camera unavailable'); (e.target as HTMLInputElement).checked = false; } }
    else { cam?.getTracks().forEach((t) => t.stop()); body.querySelector('#camv')?.remove(); }
  });
  const u = headingService.events.on('heading', (h) => { heading = h; draw(); orient(); });
  const u2 = app.events.on('window', (w) => { (body.querySelector('#eeg') as HTMLElement).textContent = `EEG · α ${fmt(100 * w.global.rel.alpha, 0)}% · ${w.valid ? 'clean' : 'artifact'}`; });
  void headingService.start(); show(idx, false);
  return () => { u(); u2(); cancelAnimationFrame(raf); cam?.getTracks().forEach((t) => t.stop()); void stopSpeaking(); audio.stopNarration(); };
}

function contemplative(body: HTMLElement, params: URLSearchParams) {
  if (app.runner) return runView(body);
  const pid = params.get('p') ?? 'standard20';
  body.innerHTML = `<div class="panel warnbox"><b>Modern adaptation.</b> These timed sessions are a modern research format based on the text's themes and imagery. They do not reproduce the historical operation and do not claim any mechanism of supernatural contact. You can pause, skip or end at any moment. ${tag('modern_digital_adaptation', 'Modern digital adaptation')}</div>
    <div class="panel"><h3>Configuration</h3><select id="proto">${PROTOCOLS.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select><p class="sub" id="desc"></p>
      <label>Passage for the reading phase</label><select id="sec">${SECTIONS.map((s) => `<option value="${s.letter}">Section ${s.letter}${s.title ? ' — ' + esc(s.title) : ''}</option>`).join('')}</select>
      <label class="inline"><input type="checkbox" id="ambient" checked> Ambient sound</label><label class="inline"><input type="checkbox" id="env"> Environmental sound (air)</label><label class="inline"><input type="checkbox" id="tone" ${app.settings.feedbackTone ? 'checked' : ''}> Soft feedback tone (contemplation only)</label></div>
    <div class="panel" id="pre"></div>
    <div class="panel"><h3>Before you begin</h3><ul><li>Sit comfortably somewhere you will not be disturbed. Keep the phone where you can reach it.</li><li>Do not combine sessions with fasting, sleep deprivation, intoxicants or other physically destabilising practices.</li><li>If you feel distressed or confused at any point, press <b>Ground &amp; exit</b>.</li></ul>
    <button id="go" style="width:100%">Begin session</button></div>`;
  const desc = () => { const p = protocolById((body.querySelector('#proto') as HTMLSelectElement).value); (body.querySelector('#desc') as HTMLElement).textContent = `${p.description}${p.condition === 'secular_control' ? ' Duration-matched neutral control: same phases, neutral reading.' : ''}`; (body.querySelector('#sec') as HTMLElement).parentElement!.querySelectorAll('#sec').forEach((el) => ((el as HTMLElement).style.display = p.readingSource === 'liber_samekh' ? '' : 'none')); };
  body.querySelector('#proto')!.addEventListener('change', desc); desc();
  const pre = () => { const d = app.provider?.device(); const q = app.quality ? Object.values(app.quality.byChannel).filter((c) => c.status === 'great' || c.status === 'good').length : 0;
    (body.querySelector('#pre') as HTMLElement).innerHTML = d ? `<b>${esc(d.nickname)}</b> ${d.simulated ? tag('sim', 'Simulated') : ''} · ${q}/${d.channelNames.length} channels good · <span class="mono">${esc(app.connection)}</span>${q < 6 && !d.simulated ? '<p class="warnbox">Fewer than six channels have good contact. Adjust the headset before starting for usable data.</p>' : ''}`
      : `<p>No headset connected. <a href="#/lab">Connect in the EEG Laboratory</a> — or use the clearly labelled simulator there.</p>`; };
  pre(); const u = app.events.on('quality', pre);
  body.querySelector('#go')!.addEventListener('click', async () => {
    const p = protocolById((body.querySelector('#proto') as HTMLSelectElement).value);
    try {
      await audio.resume(); if ((body.querySelector('#ambient') as HTMLInputElement).checked) audio.startAmbient(); if ((body.querySelector('#env') as HTMLInputElement).checked) audio.startEnvironment();
      app.saveSettings({ feedbackTone: (body.querySelector('#tone') as HTMLInputElement).checked });
      const r = await app.startRecording(p); if (p.readingSource === 'liber_samekh') r.section = `I.${(body.querySelector('#sec') as HTMLSelectElement).value}`;
      u(); runView(body);
    } catch (e) { toast(String((e as Error).message ?? e)); }
  });
  return () => u();
}

function runView(body: HTMLElement) {
  const r = app.runner!; const recent: WindowFeatures[] = [];
  let heading = headingService.state;
  body.innerHTML = `<div class="panel"><div class="row" style="justify-content:space-between"><b id="ph"></b><span class="mono" id="clock"></span></div><div class="phasebar"><div id="bar" style="width:0"></div></div><p id="instr" style="font-family:var(--serif);font-size:1.15rem"></p></div>
    <div class="chamber" id="stage"><div id="circle"></div><div class="compass-mini" id="compass"></div><div class="overlay-eeg" id="eeg"></div></div>
    <div id="reading"></div>
    <div class="panel" id="fbpanel"></div>
    <div class="actions"><button class="ghost" id="pause">Pause</button><button class="ghost" id="skip">Skip phase</button><button class="ghost" id="obs">Mark observation</button><button class="ghost" id="aloud">I am reading aloud</button><button class="ghost" id="move">Mark movement</button><button class="danger" id="end">End session</button><button class="danger" id="ground">Ground &amp; exit</button></div>`;
  bindTextInteractions(body);
  let lastPhase = -1;
  const render = (st: RunnerState | null) => {
    if (!st) return; const p = st.protocol.phases[st.phaseIndex];
    if (st.finished) { void finish(''); return; }
    (body.querySelector('#ph') as HTMLElement).textContent = `${st.phaseIndex + 1}/${st.protocol.phases.length} · ${p.label}${st.paused ? ' · PAUSED' : ''}`;
    (body.querySelector('#clock') as HTMLElement).textContent = `${st.phaseRemaining !== null ? hms(st.phaseRemaining) + ' left · ' : ''}${hms(st.totalElapsed)}`;
    (body.querySelector('#bar') as HTMLElement).style.width = p.seconds ? `${(100 * st.phaseElapsed) / p.seconds}%` : '0';
    (body.querySelector('#pause') as HTMLElement).textContent = st.paused ? 'Resume' : 'Pause';
    if (st.phaseIndex !== lastPhase) {
      lastPhase = st.phaseIndex; (body.querySelector('#instr') as HTMLElement).textContent = p.instruction;
      const rd = body.querySelector('#reading') as HTMLElement;
      if (p.kind === 'reading') {
        if (st.protocol.readingSource === 'secular_text') { rd.innerHTML = `<div class="panel"><h2>${esc(SECULAR_TEXT.title)}</h2>${SECULAR_TEXT.paragraphs.map((x) => `<p class="text-block">${esc(x)}</p>`).join('')}<p class="sub">Neutral control text written for this app. ${tag('modern_digital_adaptation', 'Modern')}</p></div>`; r.setSection(SECULAR_TEXT.id); }
        else { const s = SECTIONS.find((x) => `I.${x.letter}` === r.section) ?? SECTIONS[0]; rd.innerHTML = `<div class="panel">${point1Html(s)}</div>`; r.setSection(`I.${s.letter}`); }
      } else rd.innerHTML = '';
    }
  };
  const drawCircle = (fb: number | null) => {
    (body.querySelector('#circle') as HTMLElement).innerHTML = circleSvg({ heading: heading.heading, active: r.section, boleskine: app.location ? boleskineBearing(app.location.lat, app.location.lon).bearing : null, feedback: app.settings.feedbackMode === 'immersive' ? fb : null, colour: app.settings.colourCorrespondences, reduced: app.settings.reducedMotion });
    (body.querySelector('#compass') as HTMLElement).innerHTML = compassSvg(heading);
  };
  const onWindow = (w: WindowFeatures) => {
    recent.push(w); if (recent.length > 30) recent.shift();
    const p = r.phase; const allowed = !!p?.feedbackAllowed;
    const fv = allowed ? feedbackValue(w, recent, app.settings.feedbackVariable) : { value: null, reason: 'feedback is off in this phase' };
    drawCircle(fv.value);
    if (app.settings.feedbackTone && allowed) audio.feedback(fv.value); else audio.feedback(null);
    (body.querySelector('#eeg') as HTMLElement).textContent = `${w.valid ? 'signal clean' : 'artifact: ' + w.reasons.join(', ')}`;
    const mode = app.settings.feedbackMode;
    (body.querySelector('#fbpanel') as HTMLElement).innerHTML = mode === 'immersive' ? `<p class="sub">Feedback: ${esc(fv.value === null ? fv.reason : 'the faint violet ring follows the selected measure')}. It is a physiological measure only.</p>`
      : mode === 'fiveband' ? `<div class="grid">${(['delta', 'theta', 'alpha', 'beta', 'gamma'] as const).map((b) => `<div class="stat"><div class="k">${b}</div><div class="v">${fmt(100 * w.global.rel[b], 1)}%</div><div class="sub">z ${fmt(w.z[b] ?? null, 2) || '—'}</div></div>`).join('')}</div>`
      : `<p class="sub">Research view is in the EEG Laboratory → Live.</p>`;
  };
  let done = false;
  const finish = async (why: string) => {
    if (done) return; done = true; uR(); uW(); uH(); audio.stopFeedback(); await audio.stopAll(); const id = await app.endRecording(why);
    if (id) { await summaryFor(id, true); location.hash = `#/journal?new=1&session=${encodeURIComponent(id)}`; }
  };
  body.querySelector('#pause')!.addEventListener('click', () => (r.state().paused ? r.resume() : r.pause()));
  body.querySelector('#skip')!.addEventListener('click', () => r.next(true));
  body.querySelector('#obs')!.addEventListener('click', () => { const t = prompt('Observation (stored with an exact timestamp for later EEG comparison):'); if (t) { r.observation(t); toast('Observation marked'); } });
  let aloud = false; body.querySelector('#aloud')!.addEventListener('click', (e) => { aloud = !aloud; r.setSpeech(aloud); (e.target as HTMLElement).textContent = aloud ? 'Stopped reading aloud' : 'I am reading aloud'; toast(aloud ? 'Speech interval marked: EEG flagged for this time' : 'Speech interval ended'); });
  body.querySelector('#move')!.addEventListener('click', () => { r.movement(); toast('Movement marked'); });
  body.querySelector('#end')!.addEventListener('click', () => { if (confirm('End the session now? Everything recorded so far is kept.')) void finish('ended early by user'); });
  body.querySelector('#ground')!.addEventListener('click', () => { r.rec.mark('grounding_exit', 'user chose grounding exit', 'user'); void finish('grounding exit').then(() => groundingScreen()); });
  const uR = app.events.on('runner', render), uW = app.events.on('window', onWindow), uH = headingService.events.on('heading', (h) => { heading = h; drawCircle(null); });
  render(r.state()); drawCircle(null);
  return () => { uR(); uW(); uH(); };
}

export function groundingScreen() {
  const f = document.createElement('div'); f.className = 'fullscreen';
  f.innerHTML = `<h1>Pause and ground</h1><div class="text-block">
    <p>The session has ended and the recording is saved.</p><p>Look around the room and name five things you can see.</p><p>Feel your feet on the floor and the weight of your body in the chair.</p>
    <p>Breathe slowly: in for four, out for six, a few times.</p><p>Drink some water. Switch on a light. Move around normally.</p></div>
    <p class="sub">If distress or confusion continues, contact someone you trust or a medical professional. In an emergency call your local emergency number.</p>
    <button id="ok">I'm OK — close</button>`;
  document.body.appendChild(f); f.querySelector('#ok')!.addEventListener('click', () => f.remove());
}
