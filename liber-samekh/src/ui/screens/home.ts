import { app } from '../../app/state';
import { audio } from '../../audio/engine';
import { hms } from '../../core/util';
import { buildRite, riteSeconds } from '../../practice/rite';
import { listSessions } from '../../session/analysis';
import { esc, tag, toast } from '../dom';
import { sealSvg } from './seal';

export async function renderHome(root: HTMLElement) {
  if (app.practice) { location.hash = '#/rite'; return; }
  const full = Math.round(riteSeconds(buildRite('full')) / 60), short = Math.round(riteSeconds(buildRite('short')) / 60);
  const pace = (localStorage.getItem('ls-pace') as 'full' | 'short') || 'full';
  root.innerHTML = `
  <section class="home">
    <div class="home-seal">${sealSvg(app.settings.reducedMotion)}</div>
    <h1 class="home-title">Liber Samekh</h1>
    <p class="home-sub">A guided rite of the Bornless One</p>
    <p class="home-lede">Walk through Crowley's ritual step by step — the Oath at the centre, the four quarters, Spirit rising and received — with each step explained, a quiet contemplation after each, gentle neurofeedback, and a report of your EEG at the end.</p>

    <div class="pace" role="radiogroup" aria-label="Length">
      <button class="pace-card ${pace === 'full' ? 'on' : ''}" data-pace="full" role="radio" aria-checked="${pace === 'full'}"><b>Full rite</b><span>about ${full} min</span><small>Longer contemplations and an eight-minute silence</small></button>
      <button class="pace-card ${pace === 'short' ? 'on' : ''}" data-pace="short" role="radio" aria-checked="${pace === 'short'}"><b>Short rite</b><span>about ${short} min</span><small>The same sequence, shorter pauses</small></button>
    </div>

    <div class="headset-chip" id="chip"></div>

    <button class="begin" id="begin">Begin the rite</button>
    <div class="home-opts">
      <label class="inline"><input type="checkbox" id="voice" ${app.settings.narration !== 'none' ? 'checked' : ''}> Spoken guidance${app.settings.narration === 'voicebox' && app.voicebox.configured() ? ` · ${esc(app.settings.voiceboxVoice)}` : ''}</label>
      <label class="inline"><input type="checkbox" id="amb" ${localStorage.getItem('ls-ambient') !== '0' ? 'checked' : ''}> Ambient sound</label>
      <label class="inline"><input type="checkbox" id="tone" ${app.settings.feedbackTone ? 'checked' : ''}> Feedback tone</label>
    </div>
    ${app.settings.narration === 'voicebox' && !app.voicebox.configured() ? `<p class="home-note"><a href="#/settings?focus=voicebox">Set up narration in your Voicebox voice (${esc(app.settings.voiceboxVoice)}) →</a></p>` : ''}
    <p class="home-note">A modern guided practice based on the historical text. It does not claim to reproduce the original operation or to produce contact with any being. The EEG measures physiology only.</p>
  </section>
  <section class="home-last" id="last"></section>
  <section class="home-more">
    <a href="#/study" class="more-card"><b>Study the text</b><span>The complete Liber Samekh, commentary, names, symbols and history</span></a>
    <a href="#/chamber?mode=contemplative" class="more-card"><b>Research sessions</b><span>Fixed-length protocols and a secular control for comparison</span></a>
  </section>`;
  const chip = () => {
    const d = app.provider?.device(); const el = root.querySelector('#chip') as HTMLElement;
    if (!d) { el.innerHTML = `<span class="dot off"></span> No headset — you can practise without EEG, or <a href="#/lab">connect your Crown</a>.`; return; }
    const good = app.quality ? Object.values(app.quality.byChannel).filter((c) => c.status === 'great' || c.status === 'good').length : 0;
    el.innerHTML = `<span class="dot ${good >= 6 || d.simulated ? 'on' : 'warn'}"></span> ${esc(d.nickname)} ${d.simulated ? tag('sim', 'simulated') : ''} · ${good}/${d.channelNames.length} sensors in good contact`;
  };
  chip(); const u1 = app.events.on('quality', chip), u2 = app.events.on('connection', chip);
  root.querySelectorAll<HTMLElement>('[data-pace]').forEach((b) => b.addEventListener('click', () => {
    localStorage.setItem('ls-pace', b.dataset.pace!); root.querySelectorAll('.pace-card').forEach((c) => { c.classList.toggle('on', c === b); c.setAttribute('aria-checked', String(c === b)); });
  }));
  root.querySelector('#voice')!.addEventListener('change', (e) => app.saveSettings({ narration: (e.target as HTMLInputElement).checked ? (app.voicebox.configured() ? 'voicebox' : 'tts') : 'none' }));
  root.querySelector('#tone')!.addEventListener('change', (e) => app.saveSettings({ feedbackTone: (e.target as HTMLInputElement).checked }));
  root.querySelector('#amb')!.addEventListener('change', (e) => localStorage.setItem('ls-ambient', (e.target as HTMLInputElement).checked ? '1' : '0'));
  root.querySelector('#begin')!.addEventListener('click', async () => {
    try {
      await audio.resume(); if (localStorage.getItem('ls-ambient') !== '0') audio.startAmbient();
      await app.startPractice((localStorage.getItem('ls-pace') as 'full' | 'short') || 'full');
      location.hash = '#/rite';
    } catch (e) { toast(String((e as Error).message ?? e)); }
  });
  void (async () => {
    const m = (await listSessions(app.store)).find((x) => x.protocolId.startsWith('rite-'));
    if (m) (root.querySelector('#last') as HTMLElement).innerHTML = `<a class="last-card" href="#/journey?id=${encodeURIComponent(m.sessionId)}"><span>Your last rite</span><b>${esc(new Date(m.startedUtc).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</b><small>${hms(m.durationSec)} · ${esc(m.protocolTitle)}${m.simulated ? ' · simulated' : ''} — see the journey →</small></a>`;
  })();
  return () => { u1(); u2(); };
}
