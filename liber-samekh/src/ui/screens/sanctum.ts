import { app } from '../../app/state';
import { astroContext } from '../../astro/context';
import { fmt, hms } from '../../core/util';
import { Journal } from '../../journal/store';
import { TEXT } from '../../content/text';
import { $, esc, stat, tag } from '../dom';
import { lineChart } from '../charts';
import { sessionsWithSummaries } from '../sessions';
import { sealSvg } from './seal';

const PLANET_GLYPH: Record<string, string> = { sun: '☉', moon: '☽', mercury: '☿', venus: '♀', mars: '♂', jupiter: '♃', saturn: '♄' };

export async function renderSanctum(root: HTMLElement) {
  root.innerHTML = `
  <div class="hero"><div class="seal">${sealSvg(app.settings.reducedMotion)}</div>
    <h1>LIBER SAMEKH</h1><div class="subtitle">The Bornless One · The Knowledge and Conversation of the Holy Guardian Angel</div>
    <div class="sub" style="margin-top:6px">Discovery Science, Inc.</div></div>
  <div class="actions" style="margin-top:14px">
    <button data-go="#/liber">Explore Liber Samekh</button>
    <button data-go="#/chamber?mode=contemplative">Begin Contemplative Session</button>
    <button class="ghost" data-go="#/lab">Enter EEG Laboratory</button>
    <button class="ghost" data-go="#/liber?view=study">Study the Original Text</button>
    <button class="ghost" data-go="#/lab?tab=sessions">Review Previous Sessions</button>
  </div>
  <div class="panel"><div class="grid" id="sky"></div><p class="sub" id="skynote"></p></div>
  <div class="panel"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Headset</h3><span id="conn"></span></div><div class="dots" id="dots" style="margin-top:8px"></div><p class="sub" id="dev"></p></div>
  <div class="grid2"><div class="panel" id="recent"><h3>Most recent session</h3><p class="sub">No sessions recorded yet.</p></div>
    <div class="panel"><h3>Recording quality across sessions</h3><canvas class="chart" id="trend"></canvas></div></div>
  <div class="panel" id="notes"><h3>Previous session notes</h3><p class="sub">None yet.</p></div>
  <div class="panel"><h3>Edition</h3><p class="sub">${esc(TEXT.work)} — ${esc(TEXT.first_publication)}. Witness: O.T.O. Hungary web edition, retrieved ${esc(TEXT.witness.retrieved_utc)} · text version <span class="mono">${esc(TEXT.text_version)}</span>. ${tag('primary_text', 'Primary text')}</p></div>`;
  root.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.addEventListener('click', () => { location.hash = b.dataset.go!; }));

  const sky = () => {
    const now = new Date(); const a = astroContext(now, app.location);
    const sun = a.bodies.find((b) => b.body === 'sun')!, moon = a.bodies.find((b) => b.body === 'moon')!;
    $('#sky', root)!.innerHTML = stat('Local time', now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), false) + stat('Date', now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), true)
      + stat('Sun', app.location ? `${fmt(sun.altitude, 1)}° alt · ${fmt(sun.azimuth, 0)}° az` : `${sun.sign} ${fmt(sun.degree, 0)}°`, true)
      + stat('Moon', `${esc(a.moon.phaseName)} · ${Math.round(a.moon.illumination * 100)}%`, true)
      + stat('Planetary hour', a.planetaryHour ? `${PLANET_GLYPH[a.planetaryHour.hourRuler]} ${a.planetaryHour.hourRuler} (${a.planetaryHour.isDay ? 'day' : 'night'} hour ${a.planetaryHour.index}) · day of ${a.planetaryHour.dayRuler}` : app.location ? 'unavailable (polar)' : 'set a location in Settings', true);
    $('#skynote', root)!.innerHTML = `Context only. Liber Samekh prescribes no astronomical or astrological timing. ${tag('modern_digital_adaptation', 'Modern context')}`;
  };
  sky(); const t = setInterval(sky, 30000);
  const conn = () => {
    const d = app.provider?.device();
    $('#conn', root)!.innerHTML = d ? `${d.simulated ? tag('sim', 'Simulated device') + ' ' : ''}<span class="mono">${esc(app.connection)}</span>${app.status?.battery != null ? ` · battery ${Math.round(app.status.battery)}%` : ''}` : '<span class="sub">not connected</span>';
    const names = d?.channelNames ?? ['CP3', 'C3', 'F5', 'PO3', 'PO4', 'F6', 'C4', 'CP4'];
    $('#dots', root)!.innerHTML = names.map((n) => { const q = app.quality?.byChannel[n]?.status ?? ''; return `<span class="q-${esc(q)}" title="${esc(q || 'no data')}">${esc(n)}<br>${esc(q || '—')}</span>`; }).join('');
    $('#dev', root)!.textContent = d ? `${d.nickname} · ${d.model} · ${d.samplingRate} Hz · channel order from ${d.channelNamesSource === 'device_metadata' ? 'device metadata' : 'simulator'}` : 'Connect a Neurosity Crown (or the clearly labelled simulator) in the EEG Laboratory.';
  };
  conn(); const u1 = app.events.on('quality', conn), u2 = app.events.on('connection', conn), u3 = app.events.on('status', conn);

  void (async () => {
    const all = (await sessionsWithSummaries(30)).filter((x) => x.s);
    if (all.length) {
      const { m, s } = all[0];
      $('#recent', root)!.innerHTML = `<h3>Most recent session</h3><p>${esc(new Date(m.startedUtc).toLocaleString())} · ${esc(m.protocolTitle)} ${m.simulated ? tag('sim', 'simulated') : ''}</p>
        <div class="grid">${stat('Duration', hms(m.durationSec))}${stat('Quality', `${s!.qualityScore.value}`)}${stat('Valid windows', `${s!.windows.valid}/${s!.windows.total}`)}</div>
        <p><a href="#/lab?tab=report&id=${encodeURIComponent(m.sessionId)}">Open report →</a></p>`;
      const rev = [...all].reverse();
      lineChart($('#trend', root) as HTMLCanvasElement, rev.map((_, i) => i + 1), [{ label: 'quality score', values: rev.map((x) => x.s!.qualityScore.value), colour: '#EACB70' }, { label: 'valid %', values: rev.map((x) => 100 * x.s!.windows.validFraction), colour: '#4FA36A' }], { yMin: 0, yMax: 100 });
    }
    const j = (await new Journal(app.store).all()).slice(0, 3);
    if (j.length) $('#notes', root)!.innerHTML = '<h3>Previous session notes</h3>' + j.map((e) => `<p><b>${esc(e.date)}</b> ${esc((e.intention || e.thoughts || e.insights || '').slice(0, 220))}</p>`).join('') + '<p><a href="#/journal">Liber Actionum →</a></p>';
  })();
  return () => { clearInterval(t); u1(); u2(); u3(); };
}
