import { app } from '../../app/state';
import { audio, CHANNELS } from '../../audio/engine';
import { esc, toast } from '../dom';
import { FEEDBACK_VARIABLES } from '../feedback';

export function renderSettings(root: HTMLElement) {
  const s = app.settings;
  const chk = (k: keyof typeof s, l: string) => `<label class="inline"><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}> ${esc(l)}</label>`;
  root.innerHTML = `<h1>Settings</h1>
    <div class="panel"><h3>Display</h3>${chk('reducedMotion', 'Reduced motion')}${chk('colourCorrespondences', 'Colour correspondences')}${chk('showLabels', 'Symbol labels')}</div>
    <div class="panel"><h3>Location (optional)</h3><p class="sub">Used only on the phone for true north, the direction of Boleskine, sunrise/sunset and the planetary hour. Never uploaded.</p>
      ${chk('useLocation', 'Use device location')}<div class="grid"><div><label>Or latitude</label><input id="lat" type="number" step="0.0001" value="${s.manualLocation?.lat ?? ''}"></div><div><label>Longitude</label><input id="lon" type="number" step="0.0001" value="${s.manualLocation?.lon ?? ''}"></div></div>
      <div class="row" style="margin-top:8px"><button class="ghost" id="loc">Apply</button><span class="sub" id="locst">${app.location ? `${app.location.lat.toFixed(3)}, ${app.location.lon.toFixed(3)} (${esc(app.location.source)})` : 'not set'}</span></div></div>
    <div class="panel"><h3>Audio</h3>${CHANNELS.map((c) => `<label>${c}</label><input type="range" min="0" max="1" step="0.05" value="${audio.volumes[c]}" data-vol="${c}">`).join('')}
      <label class="inline"><input type="checkbox" id="mute" ${audio.muted ? 'checked' : ''}> Silent mode</label>
      <label>Narration</label><select id="narr"><option value="none">Off</option><option value="recorded">My recordings (fallback: device TTS)</option><option value="tts">Device text-to-speech</option></select>
      <label>Speech rate</label><input type="range" min="0.5" max="1.2" step="0.05" value="${s.ttsRate}" id="rate"></div>
    <div class="panel"><h3>Neurofeedback</h3><label>Display</label><select id="fbm"><option value="immersive">Immersive (subtle ring)</option><option value="fiveband">Five-band</option><option value="research">Research</option></select>
      <label>Feedback variable</label><select id="fbv">${FEEDBACK_VARIABLES.map((v) => `<option value="${v.id}">${esc(v.label)}</option>`).join('')}</select>
      <label>Z threshold for "time above" and sustained elevation</label><input type="number" id="zt" step="0.5" min="1" max="5" value="${s.zThreshold}">
      <p class="sub">Feedback pauses automatically when signal quality is inadequate. It never announces the presence of any being and does not reward escalating intensity.</p></div>
    <div class="panel"><h3>Exports</h3>${chk('includeJournalInExport', 'Offer journal entries in exports by default')}${chk('encryptExports', 'Encrypt research ZIP by default')}<label>Max. raw rows in the XLSX "EEG Samples" sheet</label><input type="number" id="xr" min="1000" max="1048574" value="${s.xlsxRawRows}"></div>
    <div class="panel"><h3>Privacy</h3><p>All data stay on this phone. The app has no advertising or analytics SDKs. Network use: Neurosity's own service when you connect a Crown; nothing else.</p>
      <button class="danger" id="wipe">Delete ALL data (sessions, journal, audio, settings)</button></div>
    <div class="panel"><p class="sub">Liber Samekh v1.0.0 · Discovery Science, Inc. · <a href="#/about">About, privacy policy and limitations</a></p></div>`;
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
  root.querySelector('#wipe')!.addEventListener('click', async () => {
    if (app.recorder) return toast('Stop the recording first');
    if (!confirm('Permanently delete every session, journal entry, recording and setting on this phone?') || !confirm('This cannot be undone. Delete everything?')) return;
    for (const d of ['sessions', 'journal', 'audio']) await app.store.removeDir(d);
    try { localStorage.clear(); indexedDB.deleteDatabase('liber-samekh-files'); } catch { /* */ }
    await app.neurosity.logout().catch(() => undefined); toast('All data deleted'); setTimeout(() => location.reload(), 800);
  });
}
