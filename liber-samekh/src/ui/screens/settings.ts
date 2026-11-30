import { app } from '../../app/state';
import { audio, CHANNELS } from '../../audio/engine';
import { esc, toast } from '../dom';
import { FEEDBACK_VARIABLES } from '../feedback';
import { listVoices } from '../../audio/voicebox';
import { buildRite, narrationText, passageText } from '../../practice/rite';
import { TEXT } from '../../content/text';

export function renderSettings(root: HTMLElement, params?: URLSearchParams) {
  const s = app.settings;
  const chk = (k: keyof typeof s, l: string) => `<label class="inline"><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}> ${esc(l)}</label>`;
  root.innerHTML = `<h1>Settings</h1>
    <div class="panel"><h3>Display</h3>${chk('reducedMotion', 'Reduced motion')}${chk('colourCorrespondences', 'Colour correspondences')}${chk('showLabels', 'Symbol labels')}</div>
    <div class="panel"><h3>Location (optional)</h3><p class="sub">Used only on the phone for true north, the direction of Boleskine, sunrise/sunset and the planetary hour. Never uploaded.</p>
      ${chk('useLocation', 'Use device location')}<div class="grid"><div><label>Or latitude</label><input id="lat" type="number" step="0.0001" value="${s.manualLocation?.lat ?? ''}"></div><div><label>Longitude</label><input id="lon" type="number" step="0.0001" value="${s.manualLocation?.lon ?? ''}"></div></div>
      <div class="row" style="margin-top:8px"><button class="ghost" id="loc">Apply</button><span class="sub" id="locst">${app.location ? `${app.location.lat.toFixed(3)}, ${app.location.lon.toFixed(3)} (${esc(app.location.source)})` : 'not set'}</span></div></div>
    <div class="panel"><h3>Audio</h3>${CHANNELS.map((c) => `<label>${c}</label><input type="range" min="0" max="1" step="0.05" value="${audio.volumes[c]}" data-vol="${c}">`).join('')}
      <label class="inline"><input type="checkbox" id="mute" ${audio.muted ? 'checked' : ''}> Silent mode</label>
      <label>Narration</label><select id="narr"><option value="none">Off</option><option value="voicebox">My Voicebox voice</option><option value="recorded">My recordings (fallback: device TTS)</option><option value="tts">Device text-to-speech</option></select>
      <label>Speech rate</label><input type="range" min="0.5" max="1.2" step="0.05" value="${s.ttsRate}" id="rate"></div>
    <div class="panel" id="vbpanel"><h3>Voicebox narration</h3>
      <p class="sub">Uses the Voicebox app on your computer to speak the rite in your cloned voice. In Voicebox, open Settings → Server and turn on <b>Allow network access</b>, keep the phone on the same Wi-Fi, and enter the computer's address below (shown in Voicebox, e.g. 192.168.1.20). Clips are saved on the phone after the first time, so prepared rites play offline. Text goes only to your own computer.</p>
      <label>Computer address</label><input id="vburl" placeholder="192.168.1.20:17493" value="${esc(s.voiceboxUrl)}" inputmode="url" autocomplete="off">
      <label>Voice</label><select id="vbvoice"><option>${esc(s.voiceboxVoice)}</option></select>
      <label class="inline"><input type="checkbox" id="vbpass" ${s.voiceboxReadPassages ? 'checked' : ''}> Also read the words of each section aloud</label>
      <div class="row" style="margin-top:8px"><button class="ghost" id="vbtest">Connect &amp; list voices</button><button class="ghost" id="vbhear">Hear a sample</button><button id="vbprep">Prepare all narration</button></div>
      <p class="sub" id="vbstatus"></p></div>
    <div class="panel"><h3>Neurofeedback</h3><label>Display</label><select id="fbm"><option value="immersive">Immersive (subtle ring)</option><option value="fiveband">Five-band</option><option value="research">Research</option></select>
      <label>Feedback variable</label><select id="fbv">${FEEDBACK_VARIABLES.map((v) => `<option value="${v.id}">${esc(v.label)}</option>`).join('')}</select>
      <label>Z threshold for "time above" and sustained elevation</label><input type="number" id="zt" step="0.5" min="1" max="5" value="${s.zThreshold}">
      <p class="sub">Feedback pauses automatically when signal quality is inadequate. It never announces the presence of any being and does not reward escalating intensity.</p></div>
    <div class="panel"><h3>Exports</h3>${chk('includeJournalInExport', 'Offer journal entries in exports by default')}${chk('encryptExports', 'Encrypt research ZIP by default')}<label>Max. raw rows in the XLSX "EEG Samples" sheet</label><input type="number" id="xr" min="1000" max="1048574" value="${s.xlsxRawRows}"></div>
    <div class="panel"><h3>Privacy</h3><p>All data stay on this phone. The app has no advertising or analytics SDKs. Network use: Neurosity's own service when you connect a Crown; nothing else.</p>
      <button class="danger" id="wipe">Delete ALL data (sessions, journal, audio, settings)</button></div>
    <div class="panel"><p class="sub">Liber Samekh v1.2.0 · Discovery Science, Inc. · <a href="#/about">About, privacy policy and limitations</a></p></div>`;
  root.querySelectorAll<HTMLInputElement>('[data-k]').forEach((el) => el.addEventListener('change', () => { app.saveSettings({ [el.dataset.k!]: el.checked } as any); if (el.dataset.k === 'useLocation') void app.refreshLocation(); }));
  (root.querySelector('#narr') as HTMLSelectElement).value = s.narration; (root.querySelector('#fbm') as HTMLSelectElement).value = s.feedbackMode; (root.querySelector('#fbv') as HTMLSelectElement).value = s.feedbackVariable;
  root.querySelector('#narr')!.addEventListener('change', (e) => app.saveSettings({ narration: (e.target as HTMLSelectElement).value as any }));
  root.querySelector('#fbm')!.addEventListener('change', (e) => app.saveSettings({ feedbackMode: (e.target as HTMLSelectElement).value as any }));
  root.querySelector('#fbv')!.addEventListener('change', (e) => app.saveSettings({ feedbackVariable: (e.target as HTMLSelectElement).value as any }));
  root.querySelector('#zt')!.addEventListener('change', (e) => app.saveSettings({ zThreshold: Number((e.target as HTMLInputElement).value) || 2 }));
  root.querySelector('#xr')!.addEventListener('change', (e) => app.saveSettings({ xlsxRawRows: Math.min(1048574, Math.max(1000, Number((e.target as HTMLInputElement).value))) }));
  root.querySelector('#rate')!.addEventListener('change', (e) => app.saveSettings({ ttsRate: Number((e.target as HTMLInputElement).value) }));
  root.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((el) => el.addEventListener('input', () => audio.setVolume(el.dataset.vol as any, Number(el.value))));
  root.querySelector('#mute')!.addEventListener('change', (e) => audio.setMuted((e.target as HTMLInputElement).checked));
  root.querySelector('#loc')!.addEventListener('click', async () => {
    const lat = parseFloat((root.querySelector('#lat') as HTMLInputElement).value), lon = parseFloat((root.querySelector('#lon') as HTMLInputElement).value);
    app.saveSettings({ manualLocation: Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null });
    await app.refreshLocation(); (root.querySelector('#locst') as HTMLElement).textContent = app.location ? `${app.location.lat.toFixed(3)}, ${app.location.lon.toFixed(3)} (${app.location.source})` : 'not set';
  });
  const vbs = (t: string) => { (root.querySelector('#vbstatus') as HTMLElement).textContent = t; };
  const saveVb = () => {
    const url = (root.querySelector('#vburl') as HTMLInputElement).value.trim(), voice = (root.querySelector('#vbvoice') as HTMLSelectElement).value;
    app.saveSettings({ voiceboxUrl: url, voiceboxVoice: voice, voiceboxReadPassages: (root.querySelector('#vbpass') as HTMLInputElement).checked, ...(url ? { narration: 'voicebox' as const } : {}) });
    (root.querySelector('#narr') as HTMLSelectElement).value = app.settings.narration;
  };
  root.querySelector('#vburl')!.addEventListener('change', saveVb); root.querySelector('#vbvoice')!.addEventListener('change', saveVb); root.querySelector('#vbpass')!.addEventListener('change', saveVb);
  root.querySelector('#vbtest')!.addEventListener('click', async () => {
    saveVb(); if (!app.settings.voiceboxUrl) return vbs('Enter the computer address first.');
    vbs('Connecting…');
    try {
      const voices = await listVoices(app.settings.voiceboxUrl); const sel = root.querySelector('#vbvoice') as HTMLSelectElement;
      const want = app.settings.voiceboxVoice.toLowerCase(); const match = voices.find((v) => v.name.toLowerCase() === want || v.id.toLowerCase() === want);
      sel.innerHTML = voices.map((v) => `<option value="${esc(v.name)}" ${v === match ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
      if (!match && voices.length) { const monty = voices.find((v) => /monty/i.test(v.name)); if (monty) sel.value = monty.name; }
      saveVb(); vbs(`Connected. ${voices.length} voices found; using “${app.settings.voiceboxVoice}”.`);
    } catch (e) { vbs(`Could not reach Voicebox: ${(e as Error).message}. Check the address, that the computer is awake, Voicebox is open with network access allowed, and both are on the same Wi-Fi.`); }
  });
  root.querySelector('#vbhear')!.addEventListener('click', async () => {
    saveVb(); vbs('Generating a sample…');
    try { const u = await app.voicebox.get('Thee I invoke, the Bornless One.', 'sample'); if (u) { await audio.resume(); await audio.playNarration(u); vbs('Playing.'); } }
    catch (e) { vbs(`Voicebox error: ${(e as Error).message}`); }
  });
  root.querySelector('#vbprep')!.addEventListener('click', async () => {
    saveVb(); if (!app.voicebox.configured()) return vbs('Enter the computer address first.');
    const items: [string, string][] = [];
    for (const st of buildRite('full')) items.push([narrationText(st), st.title]);
    if (app.settings.voiceboxReadPassages) for (const sec of TEXT.point_I.sections) items.push([passageText(sec.letter), `Section ${sec.letter}`]);
    const uniq = [...new Map(items.map((i) => [i[0], i])).values()]; let done = 0, failed = 0;
    for (const [text, label] of uniq) {
      vbs(`Preparing ${done + 1} of ${uniq.length}: ${label}… (keep this screen open)`);
      try { await app.voicebox.get(text, label); } catch (e) { failed++; if (failed === 1) vbs(`Error on “${label}”: ${(e as Error).message}`); }
      done++;
    }
    vbs(failed ? `Prepared ${done - failed} of ${uniq.length} clips; ${failed} failed (they will be retried during the rite).` : `All ${uniq.length} clips ready — the rite will play in ${app.settings.voiceboxVoice}'s voice, even offline.`);
  });
  if (params?.get('focus') === 'voicebox') setTimeout(() => root.querySelector('#vbpanel')?.scrollIntoView({ block: 'start' }), 50);
  root.querySelector('#wipe')!.addEventListener('click', async () => {
    if (app.recorder) return toast('Stop the recording first');
    if (!confirm('Permanently delete every session, journal entry, recording and setting on this phone?') || !confirm('This cannot be undone. Delete everything?')) return;
    for (const d of ['sessions', 'journal', 'audio']) await app.store.removeDir(d);
    try { localStorage.clear(); indexedDB.deleteDatabase('liber-samekh-files'); } catch { /* */ }
    await app.neurosity.logout().catch(() => undefined); toast('All data deleted'); setTimeout(() => location.reload(), 800);
  });
}
