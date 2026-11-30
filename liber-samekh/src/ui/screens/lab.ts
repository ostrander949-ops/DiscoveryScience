import { app } from '../../app/state';
import { fmt, hms, mean } from '../../core/util';
import { FIVE_BANDS } from '../../dsp/bands';
import type { WindowFeatures } from '../../dsp/analyzer';
import { SimulatedProvider } from '../../eeg/simulated';
import type { EegEpoch } from '../../eeg/types';
import { buildResearchZip, buildXlsx, quickCsv } from '../../export/bundle';
import { encryptBytes } from '../../export/crypto';
import { MemorySink } from '../../export/zipstream';
import { Journal } from '../../journal/store';
import { astroContext } from '../../astro/context';
import { deleteSession, loadSession } from '../../session/analysis';
import { protocolById } from '../../session/protocols';
import { FileSink, shareFile, shareText } from '../../native/bridge';
import { TEXT } from '../../content/text';
import { BAND_COLOURS, bars, lineChart, spectrogram, traces } from '../charts';
import { esc, stat, tag, toast } from '../dom';
import { sessionsWithSummaries, summaryFor } from '../sessions';

export function renderLab(root: HTMLElement, params: URLSearchParams) {
  const tab = params.get('tab') ?? 'connect';
  const tabs = [['connect', 'Headset'], ['live', 'Live'], ['sessions', 'Sessions'], ['longitudinal', 'Longitudinal'], ...(tab === 'report' ? [['report', 'Report']] : [])];
  root.innerHTML = `<h1>EEG Laboratory</h1><p class="sub">EEG measures electrical activity at the scalp. It is not a detector of supernatural entities, and nothing here scores spiritual attainment.</p>
    <div class="seclist">${tabs.map(([k, l]) => `<button class="ghost ${k === tab ? 'active' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div id="body"></div>`;
  root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/lab?tab=${b.dataset.tab}`; }));
  const body = root.querySelector('#body') as HTMLElement;
  if (tab === 'connect') return connect(body);
  if (tab === 'live') return live(body);
  if (tab === 'sessions') return void sessions(body);
  if (tab === 'report') return void report(body, params.get('id') ?? '');
  return void longitudinal(body);
}

function connect(body: HTMLElement) {
  const d = app.provider?.device();
  body.innerHTML = `<div class="panel"><h3>Status</h3><p id="st"></p>${d ? '<button class="ghost" id="disc">Disconnect</button>' : ''}</div>
    <div class="panel"><h3>Neurosity Crown</h3><p class="sub">Sign in with your Neurosity account. Your password is sent only to Neurosity's own authentication service through the official SDK; this app never stores it. The SDK keeps you signed in on this phone until you sign out. Streaming uses Wi-Fi (the Crown and phone need internet access).</p>
      <div id="auth"><label>Email</label><input id="em" type="email" autocomplete="username"><label>Password</label><input id="pw" type="password" autocomplete="current-password"><div class="row" style="margin-top:10px"><button id="login">Sign in</button></div></div>
      <div id="devs"></div></div>
    <div class="panel"><h3>Recording stream</h3><label class="inline"><input type="radio" name="stream" value="raw" ${app.settings.stream === 'raw' ? 'checked' : ''}> <span><b>raw</b> — device-filtered (notch + 2–45 Hz). Recommended.</span></label>
      <label class="inline"><input type="radio" name="stream" value="rawUnfiltered" ${app.settings.stream === 'rawUnfiltered' ? 'checked' : ''}> <span><b>rawUnfiltered</b> — no device filtering; enables experimental high gamma (55–95 Hz).</span></label>
      <label>Mains frequency</label><select id="line"><option value="60" ${app.settings.lineHz === 60 ? 'selected' : ''}>60 Hz (Americas, parts of Asia)</option><option value="50" ${app.settings.lineHz === 50 ? 'selected' : ''}>50 Hz (Europe, Africa, most of Asia, Australia)</option></select></div>
    <div class="panel"><h3>Simulator</h3><p>${tag('sim', 'Simulated EEG')} A synthetic signal for development and testing: pink-ish noise, a 10 Hz rhythm that grows with eyes closed, and injected blinks and muscle bursts. Every file it produces is labelled simulated.</p><div class="row"><button class="ghost" id="sim">Use simulator</button>${app.provider instanceof SimulatedProvider ? '<button class="ghost" id="drop">Simulate 3-s dropout</button><button class="ghost" id="mot">Toggle simulated motion</button>' : ''}</div></div>`;
  const st = () => { const dv = app.provider?.device(); (body.querySelector('#st') as HTMLElement).innerHTML = dv ? `${esc(dv.nickname)} ${dv.simulated ? tag('sim', 'simulated') : ''} · ${esc(dv.model)} · ${dv.samplingRate} Hz · <span class="mono">${esc(app.connection)}</span>${app.status?.battery != null ? ` · battery ${Math.round(app.status.battery)}%${app.status.charging ? ' (charging)' : ''}` : ''}<br><span class="sub">Channel order (${esc(dv.channelNamesSource)}): ${esc(dv.channelNames.join(', '))}</span>` : 'Not connected.'; };
  st(); const u = app.events.on('connection', st), u2 = app.events.on('status', st);
  body.querySelectorAll<HTMLInputElement>('input[name=stream]').forEach((r) => r.addEventListener('change', () => { if (app.recorder) { toast('Cannot change during a recording'); return; } app.saveSettings({ stream: r.value as 'raw' | 'rawUnfiltered' }); toast('Applies at next connection'); }));
  body.querySelector('#line')!.addEventListener('change', (e) => app.saveSettings({ lineHz: Number((e.target as HTMLSelectElement).value) as 50 | 60 }));
  const showDevices = async () => {
    const devs = await app.neurosity.listDevices();
    (body.querySelector('#auth') as HTMLElement).innerHTML = '<p>Signed in. <button class="ghost" id="logout">Sign out</button></p>';
    body.querySelector('#logout')!.addEventListener('click', async () => { await app.neurosity.logout(); connect(body); });
    (body.querySelector('#devs') as HTMLElement).innerHTML = devs.length ? `<h3>Your devices</h3>${devs.map((d) => `<div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding:8px 0"><span><b>${esc(d.deviceNickname)}</b> · ${esc(d.model)} ${esc(d.modelVersion)} · ${d.samplingRate} Hz<br><span class="sub mono">${esc(d.channelNames.join(' '))}</span></span><button data-dev="${esc(d.deviceId)}">Connect</button></div>`).join('')}` : '<p>No devices on this account.</p>';
    body.querySelectorAll<HTMLElement>('[data-dev]').forEach((b) => b.addEventListener('click', async () => { try { b.textContent = 'Connecting…'; await app.useNeurosity(b.dataset.dev!); toast('Streaming from Crown'); connect(body); } catch (e) { toast(`Connection failed: ${(e as Error).message}`); b.textContent = 'Connect'; } }));
  };
  body.querySelector('#login')?.addEventListener('click', async () => {
    const em = (body.querySelector('#em') as HTMLInputElement).value.trim(), pw = (body.querySelector('#pw') as HTMLInputElement);
    try { await app.neurosity.login(em, pw.value); pw.value = ''; await showDevices(); } catch (e) { pw.value = ''; toast(`Sign-in failed: ${(e as Error).message}`); }
  });
  void app.neurosity.restoreSession().then((ok) => { if (ok) void showDevices(); }).catch(() => undefined);
  body.querySelector('#sim')!.addEventListener('click', async () => { if (app.recorder) return toast('Stop the recording first'); await app.useSimulated(); toast('Simulator streaming'); connect(body); });
  body.querySelector('#drop')?.addEventListener('click', () => (app.provider as SimulatedProvider).simulateDropout(3000));
  body.querySelector('#mot')?.addEventListener('click', () => { const s = (app.provider as SimulatedProvider).signal; s.motion = !s.motion; toast(`Simulated motion ${s.motion ? 'on' : 'off'}`); });
  body.querySelector('#disc')?.addEventListener('click', async () => { try { await app.disconnect(); connect(body); } catch (e) { toast((e as Error).message); } });
  return () => { u(); u2(); };
}

function live(body: HTMLElement) {
  const d = app.provider?.device();
  if (!d) { body.innerHTML = '<div class="panel"><p>Connect a headset or the simulator first (Headset tab).</p></div>'; return; }
  const n = d.channelNames.length, keep = d.samplingRate * 4; const buf = d.channelNames.map(() => new Float64Array(keep)); let pos = 0;
  body.innerHTML = `<div class="panel"><div class="row" style="justify-content:space-between"><b id="ph">${app.recorder ? 'Recording' : 'Monitoring (not recording)'}</b><span class="mono" id="clk"></span></div>
      <div class="row" style="margin-top:8px">${app.recorder ? '<button class="ghost" id="mark">Mark observation</button><button class="danger" id="stop">Stop recording</button>' : '<button id="rec">Start manual recording</button>'}
      <select id="mode" style="width:auto"><option value="research">Research view</option><option value="fiveband">Five-band view</option></select></div></div>
    <div class="panel"><h3>Eight-channel EEG (last 4 s)</h3><canvas class="chart tall" id="tr"></canvas></div>
    <div class="grid2"><div class="panel"><h3>Spectrum (last window, valid channels)</h3><canvas class="chart" id="sp"></canvas></div><div class="panel"><h3>Band power</h3><canvas class="chart" id="bp"></canvas></div></div>
    <div class="panel"><h3>Signal quality & artifacts</h3><div class="dots" id="q"></div><p id="art" class="sub"></p></div>
    <div class="panel"><h3>Baseline-normalised trend (z)</h3><canvas class="chart" id="zt"></canvas></div>`;
  const ws: WindowFeatures[] = [];
  const onEpoch = (e: EegEpoch) => { const m = e.data[0].length; for (let i = 0; i < m; i++) { for (let c = 0; c < n; c++) buf[c][pos] = e.data[e.channelNames.indexOf(d.channelNames[c])]?.[i] ?? NaN; pos = (pos + 1) % keep; } };
  const u1 = app.provider!.events.on('epoch', onEpoch);
  const tick = setInterval(() => {
    const ordered = buf.map((b) => { const o = new Float64Array(keep); o.set(b.subarray(pos), 0); o.set(b.subarray(0, pos), keep - pos); return o; });
    traces(body.querySelector('#tr') as HTMLCanvasElement, ordered, d.channelNames, 100);
    (body.querySelector('#q') as HTMLElement).innerHTML = d.channelNames.map((c) => { const q = app.quality?.byChannel[c]; return `<span class="q-${esc(q?.status ?? '')}">${esc(c)}<br>${esc(q?.status ?? '—')}</span>`; }).join('');
    if (app.runner) { const s = app.runner.state(); (body.querySelector('#clk') as HTMLElement).textContent = `${hms(s.totalElapsed)} · ${s.protocol.phases[s.phaseIndex]?.label ?? ''}`; }
  }, 250);
  // analysis windows: when not recording, run a throwaway monitor analysis through a recorder-free path is not needed — the live view shows windows from the active recorder.
  const u2 = app.events.on('window', (w) => {
    ws.push(w); if (ws.length > 150) ws.shift();
    const df = d.samplingRate / 512, sp = body.querySelector('#sp') as HTMLCanvasElement;
    lineChart(sp, w.spectrum.map((_, k) => k * df), [{ label: 'PSD µV²/Hz', values: w.spectrum, colour: '#EACB70' }], { log: true });
    const mode = (body.querySelector('#mode') as HTMLSelectElement).value;
    bars(body.querySelector('#bp') as HTMLCanvasElement, FIVE_BANDS.map((b) => b.slice(0, 5)), mode === 'fiveband' ? [{ label: 'relative %', values: FIVE_BANDS.map((b) => 100 * w.global.rel[b]), colour: '#8064BC' }] : [{ label: 'absolute µV²', values: FIVE_BANDS.map((b) => w.global.abs[b]), colour: '#C7A568' }], mode !== 'fiveband');
    (body.querySelector('#art') as HTMLElement).innerHTML = w.flags.length ? w.flags.slice(0, 8).map((f) => `${tag(f.level === 'detected' ? 'warn' : 'later_interpretation', f.level)} ${esc(f.code)}${f.channel ? ' · ' + esc(f.channel) : ''}`).join(' ') : 'No artifacts in the last window.';
    lineChart(body.querySelector('#zt') as HTMLCanvasElement, ws.map((x) => x.elapsedCenter), (['theta', 'alpha', 'beta', 'gamma'] as const).map((b) => ({ label: b, values: ws.map((x) => x.z[b] ?? null), colour: BAND_COLOURS[b] })), { hLines: [0, 2] });
  });
  body.querySelector('#rec')?.addEventListener('click', async () => { try { await app.startRecording(protocolById('manual')); live(body); } catch (e) { toast((e as Error).message); } });
  body.querySelector('#stop')?.addEventListener('click', async () => { const id = await app.endRecording(); if (id) { await summaryFor(id, true); location.hash = `#/lab?tab=report&id=${id}`; } });
  body.querySelector('#mark')?.addEventListener('click', () => { const t = prompt('Observation:'); if (t) app.runner?.observation(t); });
  if (!app.recorder) (body.querySelector('#art') as HTMLElement).textContent = 'Spectral analysis runs while recording. Start a manual recording or a session to see windows.';
  return () => { u1(); u2(); clearInterval(tick); };
}

async function sessions(body: HTMLElement) {
  body.innerHTML = '<div class="panel"><p>Loading…</p></div>';
  const all = await sessionsWithSummaries();
  if (!all.length) { body.innerHTML = '<div class="panel"><p>No sessions yet.</p></div>'; return; }
  body.innerHTML = `<div class="panel scroll-x"><table><thead><tr><th>Date</th><th>Configuration</th><th>Duration</th><th>Quality</th><th>Valid</th><th></th></tr></thead><tbody>
    ${all.map(({ m, s }) => `<tr><td>${esc(new Date(m.startedUtc).toLocaleString())}</td><td>${esc(m.protocolTitle)} ${m.simulated ? tag('sim', 'sim') : ''} ${m.status !== 'complete' ? tag('warn', m.status) : ''}</td><td class="num">${hms(m.durationSec)}</td><td class="num">${s ? s.qualityScore.value : '—'}</td><td class="num">${s ? `${s.windows.valid}/${s.windows.total}` : '—'}</td><td><a href="#/lab?tab=report&id=${encodeURIComponent(m.sessionId)}">Report</a></td></tr>`).join('')}</tbody></table></div>`;
}

async function report(body: HTMLElement, id: string) {
  const s = await loadSession(app.store, id); if (!s) { body.innerHTML = '<div class="panel"><p>Session not found.</p></div>'; return; }
  const sum = (await summaryFor(id, true))!; const m = s.manifest; const w = s.windows;
  const { analyzeSession } = await import('../../session/analysis'); analyzeSession(s, null, app.settings.zThreshold); // apply post-hoc z to windows for charts
  const x = w.map((v) => v.elapsedCenter);
  const phases = [...new Set(w.map((v) => v.phase))]; const shadeCol: Record<string, string> = { baseline_eo: 'rgba(79,163,106,.08)', baseline_ec: 'rgba(76,127,208,.08)', reading: 'rgba(234,203,112,.08)', contemplation: 'rgba(128,100,188,.12)', recovery: 'rgba(200,64,46,.06)' };
  const shade = phases.map((p) => { const pw = w.filter((v) => v.phase === p); return { from: pw[0]?.elapsedCenter ?? 0, to: pw[pw.length - 1]?.elapsedCenter ?? 0, colour: shadeCol[p] ?? 'transparent' }; });
  const zc = (b: (typeof FIVE_BANDS)[number]) => sum.bands[b]?.z;
  body.innerHTML = `${m.simulated ? '<div class="panel warnbox"><b>SIMULATED DEVICE.</b> This report describes synthetic data from the built-in simulator, not EEG.</div>' : ''}
    <div class="panel"><h2>${esc(new Date(m.startedUtc).toLocaleString())}</h2><p class="sub">${esc(m.protocolTitle)} · ${esc(m.device.nickname)} (${esc(m.device.model)}) · stream ${esc(m.stream)} · ${m.samplingRate} Hz · material: ${esc(m.historicalSections.join(', ') || '—')}</p>
      <div class="grid">${stat('Duration', hms(m.durationSec))}${stat('Recording quality', `${sum.qualityScore.value}/100`)}${stat('Samples acquired', `${sum.samples.received.toLocaleString()}`)}${stat('Expected', sum.samples.expected.toLocaleString())}${stat('Missing', sum.samples.missing.toLocaleString())}
      ${stat('Completeness', `${fmt(100 * sum.samples.completeness, 2)}%`)}${stat('Valid windows', `${sum.windows.valid}/${sum.windows.total}`)}${stat('Artifact-free', `${fmt(100 * sum.windows.artifactFreeFraction, 1)}%`)}</div>
      <details><summary>How the quality score is calculated</summary><p class="sub">${esc(sum.qualityScore.formula)}</p></details></div>
    <div class="panel scroll-x"><h3>Band statistics (valid windows)</h3><table><thead><tr><th>Band</th><th>Mean abs µV²</th><th>Max abs</th><th>Mean rel</th><th>Mean z</th><th>Median z</th><th>Max valid z</th><th>95th pct z</th><th>Time z≥${app.settings.zThreshold}</th><th>Longest sustained</th></tr></thead><tbody>
      ${FIVE_BANDS.map((b) => `<tr><td>${b}</td><td class="num">${fmt(sum.bands[b]?.absMean ?? null, 3)}</td><td class="num">${fmt(sum.bands[b]?.absMax ?? null, 3)}</td><td class="num">${fmt(sum.bands[b]?.relMean ?? null, 3)}</td><td class="num">${fmt(zc(b)?.mean ?? null, 2)}</td><td class="num">${fmt(zc(b)?.median ?? null, 2)}</td><td class="num">${fmt(zc(b)?.max ?? null, 2)}</td><td class="num">${fmt(zc(b)?.p95 ?? null, 2)}</td><td class="num">${zc(b)?.timeAboveSec ?? 0} s</td><td class="num">${zc(b)?.longestRunSec ?? 0} s</td></tr>`).join('')}</tbody></table>
      <p class="sub">Baselines: eyes open ${sum.baselines.eyesOpen ? `${sum.baselines.eyesOpen.windows} windows${sum.baselines.eyesOpen.sufficient ? '' : ' (insufficient)'}` : 'none'}; eyes closed ${sum.baselines.eyesClosed ? `${sum.baselines.eyesClosed.windows} windows${sum.baselines.eyesClosed.sufficient ? '' : ' (insufficient)'}` : 'none'}. Z-scores are not measures of spiritual achievement.</p></div>
    <div class="panel"><h3>Five-band activity over time (relative %)</h3><canvas class="chart" id="c1"></canvas></div>
    <div class="panel"><h3>Gamma (30–45 Hz) over time</h3><canvas class="chart" id="c2"></canvas><p class="sub">${esc(sum.gamma.note)}<br>Quiet-state mean ${fmt(sum.gamma.quietAbsMean, 3)} µV² over ${sum.gamma.quietWindows} windows · movement/speech windows mean ${fmt(sum.gamma.movementAbsMean, 3)} µV² over ${sum.gamma.movementOrSpeechWindows} windows (not pooled).</p></div>
    <div class="panel"><h3>Z-score trajectories</h3><canvas class="chart" id="c3"></canvas>${sum.baselines.withinSession?.sufficient ? '' : '<p class="sub">No sufficient baseline in this session (manual recordings have no baseline phase; protocols need at least 10 valid baseline windows), so no Z-scores are reported.</p>'}</div>
    <div class="grid2"><div class="panel"><h3>Mean spectrum by phase</h3><canvas class="chart" id="c4"></canvas></div><div class="panel"><h3>Spectrogram</h3><canvas class="chart" id="c5"></canvas></div></div>
    <div class="grid2"><div class="panel"><h3>Signal quality</h3><canvas class="chart" id="c6"></canvas></div><div class="panel"><h3>Channel comparison (mean rel. alpha)</h3><canvas class="chart" id="c7"></canvas></div></div>
    <div class="panel"><h3>Baseline vs reading vs contemplation vs recovery</h3><canvas class="chart" id="c8"></canvas>
      <p class="sub">Recovery / eyes-closed baseline ratios: alpha ${fmt(sum.recovery.alphaRatioVsBaselineEC, 3)}, theta ${fmt(sum.recovery.thetaRatioVsBaselineEC, 3)}, gamma ${fmt(sum.recovery.gammaRatioVsBaselineEC, 3)}. Differences between phases are descriptive; a single session cannot establish a cause.</p></div>
    <div class="panel"><h3>Artifacts</h3><p>${Object.entries(sum.artifactCounts).map(([k, v]) => `${esc(k)}: ${v.detected ? `${v.detected} detected` : ''}${v.detected && v.suspected ? ', ' : ''}${v.suspected ? `${v.suspected} suspected` : ''}`).join(' · ') || 'None.'}</p></div>
    <div class="panel" id="obs"><h3>Observations</h3>${s.events.filter((e) => e.trial_type === 'user_observation').map((e) => `<p><span class="mono">${hms(e.onset_s)}</span> ${esc(e.value)}</p>`).join('') || '<p class="sub">None marked.</p>'}</div>
    <div class="panel"><h3>Export</h3><div class="actions"><button id="csv">Quick CSV</button><button id="xlsx">XLSX workbook</button><button id="zip">Full research ZIP</button></div>
      <label class="inline"><input type="checkbox" id="edf"> Include EDF+ file</label><label class="inline"><input type="checkbox" id="bids"> Include EEG-BIDS folder</label>
      <label class="inline"><input type="checkbox" id="jr" ${app.settings.includeJournalInExport ? 'checked' : ''}> Include my journal entries for this session</label>
      <label class="inline"><input type="checkbox" id="enc" ${app.settings.encryptExports ? 'checked' : ''}> Encrypt the ZIP (AES-256)</label>
      <p class="sub">Files are created on the phone and handed to Android's share sheet; nothing is uploaded by the app.</p></div>
    <div class="panel"><button class="danger" id="del">Delete this session</button></div>`;
  const rel = (b: (typeof FIVE_BANDS)[number]) => w.map((v) => (v.valid ? 100 * v.global.rel[b] : null));
  lineChart(body.querySelector('#c1') as HTMLCanvasElement, x, FIVE_BANDS.map((b) => ({ label: b, values: rel(b), colour: BAND_COLOURS[b] })), { shade });
  lineChart(body.querySelector('#c2') as HTMLCanvasElement, x, [{ label: 'quiet gamma µV²', values: w.map((v) => v.gammaAbsQuiet), colour: BAND_COLOURS.gamma }, { label: 'all windows (incl. artifacts)', values: w.map((v) => v.global.abs.gamma), colour: 'rgba(232,217,187,.35)' }], { shade, log: true });
  lineChart(body.querySelector('#c3') as HTMLCanvasElement, x, FIVE_BANDS.map((b) => ({ label: b, values: w.map((v) => v.z[b] ?? null), colour: BAND_COLOURS[b] })), { shade, hLines: [0, app.settings.zThreshold] });
  const df = m.samplingRate / m.analysis.welch.nfft; const nb = w[0]?.spectrum.length ?? 0;
  lineChart(body.querySelector('#c4') as HTMLCanvasElement, Array.from({ length: nb }, (_, k) => k * df), phases.map((p, i) => { const pw = w.filter((v) => v.phase === p && v.valid); return { label: p, values: Array.from({ length: nb }, (_, k) => (pw.length ? mean(pw.map((v) => v.spectrum[k])) : null)), colour: ['#4FA36A', '#4C7FD0', '#EACB70', '#8064BC', '#C8402E', '#E8D9BB'][i % 6] }; }), { log: true });
  spectrogram(body.querySelector('#c5') as HTMLCanvasElement, w.map((v) => v.spectrum), df, m.analysis.spectrumMaxHz);
  lineChart(body.querySelector('#c6') as HTMLCanvasElement, x, [{ label: 'device quality ×100', values: w.map((v) => (v.deviceQualityScore === null ? null : 100 * v.deviceQualityScore)), colour: '#4FA36A' }, { label: 'completeness %', values: w.map((v) => 100 * v.completeness), colour: '#EACB70' }], { yMin: 0, yMax: 100, shade });
  bars(body.querySelector('#c7') as HTMLCanvasElement, m.channelNames, [{ label: 'rel alpha %', values: m.channelNames.map((_, i) => { const v = w.filter((q) => q.channels[i]?.valid).map((q) => 100 * q.channels[i].rel.alpha); return v.length ? mean(v) : null; }), colour: BAND_COLOURS.alpha }]);
  const pk = ['baseline_eo', 'baseline_ec', 'reading', 'contemplation', 'recovery', 'manual'].filter((p) => sum.phases.some((q) => q.phase === p));
  bars(body.querySelector('#c8') as HTMLCanvasElement, pk.map((p) => p.replace('baseline_', 'base ').slice(0, 10)), FIVE_BANDS.map((b) => ({ label: b, values: pk.map((p) => { const v = sum.phases.find((q) => q.phase === p)?.relMean[b]; return v == null ? null : 100 * v; }), colour: BAND_COLOURS[b] })));
  const ctx = async () => {
    const journal = (body.querySelector('#jr') as HTMLInputElement).checked ? await new Journal(app.store).forSession(id) : [];
    return { astronomy: astroContext(new Date(m.startedUtc), m.location), historical: { textVersion: m.textVersion, witness: TEXT.witness, sections: m.historicalSections, provenance: 'Sections displayed during the session (actual events in events.tsv)' }, journal,
      includeEdf: (body.querySelector('#edf') as HTMLInputElement).checked, includeBids: (body.querySelector('#bids') as HTMLInputElement).checked, maxXlsxRawRows: app.settings.xlsxRawRows };
  };
  const base = `LIBER-SAMEKH-${id.slice(0, 8)}`;
  body.querySelector('#csv')!.addEventListener('click', async () => { await shareText(`${base}_features.csv`, quickCsv(s)); });
  body.querySelector('#xlsx')!.addEventListener('click', async () => { toast('Building workbook…'); const sink = new FileSink(`exports/${base}.xlsx`); const rep = await buildXlsx(app.store, s, sink, await ctx(), sum); await sink.close(); if (rep.some((r) => r.truncated)) toast('Large sheet truncated at the Excel limit; full data in ZIP'); await shareFile(sink, `${base}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'EEG workbook'); });
  body.querySelector('#zip')!.addEventListener('click', async () => {
    toast('Building research ZIP…'); const enc = (body.querySelector('#enc') as HTMLInputElement).checked;
    if (enc) { const pw = prompt('Passphrase for the encrypted ZIP (min. 8 characters). It is not stored; keep it safe.'); if (!pw) return; const mem = new MemorySink(); await buildResearchZip(app.store, s, mem, await ctx(), sum);
      const out = await encryptBytes(mem.bytes(), pw); const sink = new FileSink(`exports/LIBER-SAMEKH-${id}.zip.lsenc`); await sink.write(out); await sink.close(); await shareFile(sink, `LIBER-SAMEKH-${id}.zip.lsenc`, 'application/octet-stream', 'Encrypted research export'); return; }
    const sink = new FileSink(`exports/LIBER-SAMEKH-${id}.zip`); await buildResearchZip(app.store, s, sink, await ctx(), sum); await sink.close(); await shareFile(sink, `LIBER-SAMEKH-${id}.zip`, 'application/zip', 'Research export');
  });
  body.querySelector('#del')!.addEventListener('click', async () => { if (confirm('Permanently delete this session and its EEG data from this phone?')) { await deleteSession(app.store, id); toast('Session deleted'); location.hash = '#/lab?tab=sessions'; } });
}

async function longitudinal(body: HTMLElement) {
  body.innerHTML = `<div class="panel"><h3>Filters</h3><div class="grid"><div><label>From</label><input type="date" id="from"></div><div><label>To</label><input type="date" id="to"></div>
    <div><label>Configuration</label><select id="proto"><option value="">All</option></select></div><div><label>Device</label><select id="dev"><option value="">All</option></select></div>
    <div><label>Min. quality</label><input type="number" id="minq" value="0" min="0" max="100"></div><div><label>Min. duration (min)</label><input type="number" id="mind" value="0" min="0"></div><div><label>Historical text</label><select id="txt"><option value="">All</option></select></div></div>
    <label class="inline"><input type="checkbox" id="nosim" checked> Exclude simulated sessions</label></div><div id="out"></div>`;
  const all = (await sessionsWithSummaries()).filter((x) => x.s);
  const fill = (sel: string, vals: string[]) => { (body.querySelector(sel) as HTMLSelectElement).innerHTML += [...new Set(vals)].map((v) => `<option>${esc(v)}</option>`).join(''); };
  fill('#proto', all.map((x) => x.m.protocolTitle)); fill('#dev', all.map((x) => x.m.device.nickname)); fill('#txt', all.flatMap((x) => x.m.historicalSections));
  const draw = () => {
    const v = (id: string) => (body.querySelector(id) as HTMLInputElement).value;
    const f = all.filter(({ m, s }) => (!v('#from') || m.startedUtc >= v('#from')) && (!v('#to') || m.startedUtc.slice(0, 10) <= v('#to')) && (!v('#proto') || m.protocolTitle === v('#proto')) && (!v('#dev') || m.device.nickname === v('#dev'))
      && s!.qualityScore.value >= Number(v('#minq') || 0) && m.durationSec >= 60 * Number(v('#mind') || 0) && (!v('#txt') || m.historicalSections.includes(v('#txt'))) && (!(body.querySelector('#nosim') as HTMLInputElement).checked || !m.simulated));
    const out = body.querySelector('#out') as HTMLElement;
    if (!f.length) { out.innerHTML = '<div class="panel"><p>No sessions match.</p></div>'; return; }
    const hours = f.reduce((a, x) => a + x.m.durationSec, 0) / 3600, samples = f.reduce((a, x) => a + x.s!.samples.received, 0);
    const gmax = Math.max(...f.map((x) => x.s!.bands.gamma?.z.max ?? -Infinity)), gsus = Math.max(...f.map((x) => x.s!.gamma.whole.longestRunSec));
    const ph = (x: (typeof f)[number], p: string, b: 'alpha' | 'theta') => x.s!.phases.find((q) => q.phase === p)?.zMean[b] ?? null;
    const avg = (vals: (number | null)[]) => { const q = vals.filter((y): y is number => y !== null && Number.isFinite(y)); return q.length ? mean(q) : null; };
    const exp = f.filter((x) => x.m.condition === 'liber_samekh'), ctl = f.filter((x) => x.m.condition === 'secular_control');
    const rev = [...f].reverse(); const xs = rev.map((_, i) => i + 1);
    out.innerHTML = `<div class="panel"><div class="grid">${stat('Sessions', String(f.length))}${stat('Recording hours', fmt(hours, 2))}${stat('EEG samples', samples.toLocaleString())}${stat('Highest valid gamma z', Number.isFinite(gmax) ? fmt(gmax, 2) : '—')}${stat('Longest sustained gamma', `${gsus} s`)}
      ${stat('Mean contemplation alpha z', fmt(avg(f.map((x) => ph(x, 'contemplation', 'alpha'))), 2) || '—')}${stat('Mean contemplation theta z', fmt(avg(f.map((x) => ph(x, 'contemplation', 'theta'))), 2) || '—')}</div></div>
      <div class="panel"><h3>Liber Samekh sessions vs secular control</h3><div class="scroll-x"><table><thead><tr><th></th><th>n</th><th>contempl. alpha z</th><th>contempl. theta z</th><th>max valid gamma z</th><th>quality</th></tr></thead><tbody>
        ${[['Liber Samekh', exp], ['Secular control', ctl]].map(([l, g]) => { const G = g as typeof f; return `<tr><td>${l}</td><td>${G.length}</td><td class="num">${fmt(avg(G.map((x) => ph(x, 'contemplation', 'alpha'))), 2)}</td><td class="num">${fmt(avg(G.map((x) => ph(x, 'contemplation', 'theta'))), 2)}</td><td class="num">${fmt(avg(G.map((x) => x.s!.bands.gamma?.z.max ?? null)), 2)}</td><td class="num">${fmt(avg(G.map((x) => x.s!.qualityScore.value)), 1)}</td></tr>`; }).join('')}</tbody></table></div>
        <p class="sub">Descriptive comparison only. Differences may reflect expectation, order, time of day, fatigue, headset fit or chance; small samples cannot establish causation.</p></div>
      <div class="panel"><h3>Recording quality and artifact-free % across sessions</h3><canvas class="chart" id="l1"></canvas></div>
      <div class="panel"><h3>Baseline stability (eyes-closed baseline, mean log10 alpha power)</h3><canvas class="chart" id="l2"></canvas></div>
      <div class="panel"><h3>Changes across repeated sessions (contemplation z)</h3><canvas class="chart" id="l3"></canvas></div>`;
    lineChart(out.querySelector('#l1') as HTMLCanvasElement, xs, [{ label: 'quality', values: rev.map((x) => x.s!.qualityScore.value), colour: '#EACB70' }, { label: 'artifact-free %', values: rev.map((x) => 100 * x.s!.windows.artifactFreeFraction), colour: '#4FA36A' }], { yMin: 0, yMax: 100 });
    lineChart(out.querySelector('#l2') as HTMLCanvasElement, xs, [{ label: 'EC baseline log10 alpha', values: rev.map((x) => x.s!.baselines.eyesClosed?.bands.alpha?.mean ?? null), colour: BAND_COLOURS.alpha }]);
    lineChart(out.querySelector('#l3') as HTMLCanvasElement, xs, [{ label: 'alpha', values: rev.map((x) => ph(x, 'contemplation', 'alpha')), colour: BAND_COLOURS.alpha }, { label: 'theta', values: rev.map((x) => ph(x, 'contemplation', 'theta')), colour: BAND_COLOURS.theta }, { label: 'gamma', values: rev.map((x) => x.s!.phases.find((q) => q.phase === 'contemplation')?.zMean.gamma ?? null), colour: BAND_COLOURS.gamma }], { hLines: [0] });
  };
  body.querySelectorAll('input,select').forEach((el) => el.addEventListener('change', draw)); draw();
}
