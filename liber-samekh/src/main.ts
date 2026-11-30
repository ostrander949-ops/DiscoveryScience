import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import './styles/app.css';
import { app } from './app/state';
import { ICONS, toast } from './ui/dom';
import { recoverIncomplete } from './session/analysis';
import { renderSanctum } from './ui/screens/sanctum';
import { renderLiber } from './ui/screens/liber';
import { renderChamber } from './ui/screens/chamber';
import { renderGeometry } from './ui/screens/geometry';
import { renderLab } from './ui/screens/lab';
import { renderJournal } from './ui/screens/journal';
import { renderLibrary } from './ui/screens/library';
import { renderSettings } from './ui/screens/settings';
import { renderAbout } from './ui/screens/about';
import { renderHome } from './ui/screens/home';
import { renderRite } from './ui/screens/rite';
import { renderJourney } from './ui/screens/journey';
import { renderStudy } from './ui/screens/study';

type Render = (root: HTMLElement, p: URLSearchParams) => unknown;
const ROUTES: Record<string, { title: string; render: Render; nav?: string }> = {
  home: { title: 'Practice', render: renderHome, nav: 'home' }, rite: { title: 'The Rite', render: renderRite, nav: 'home' }, journey: { title: 'Journey', render: renderJourney, nav: 'journal' },
  journal: { title: 'Journal', render: renderJournal, nav: 'journal' }, study: { title: 'Study', render: renderStudy, nav: 'study' },
  liber: { title: 'Liber DCCC', render: renderLiber, nav: 'study' }, chamber: { title: 'Chamber', render: renderChamber, nav: 'study' }, geometry: { title: 'Geometry', render: renderGeometry, nav: 'study' },
  library: { title: 'Library', render: renderLibrary, nav: 'study' }, sanctum: { title: 'Sanctum', render: renderSanctum, nav: 'home' },
  lab: { title: 'Headset & lab', render: renderLab, nav: 'lab' }, settings: { title: 'Settings', render: renderSettings, nav: 'settings' }, about: { title: 'About', render: renderAbout, nav: 'settings' },
};
const NAV = ['home', 'journal', 'study', 'lab'];
const LABEL: Record<string, string> = { home: 'Practice', journal: 'Journal', study: 'Study', lab: 'Headset' };
const NAV_ICON: Record<string, string> = { home: ICONS.chamber, journal: ICONS.journal, study: ICONS.liber, lab: ICONS.lab };

let cleanup: (() => void) | null = null;
async function route() {
  const [path, q] = (location.hash.replace(/^#\/?/, '') || 'home').split('?');
  const r = ROUTES[path] ?? ROUTES.home; const root = document.getElementById('app')!;
  try { cleanup?.(); } catch { /* ignore */ } cleanup = null;
  document.title = `${r.title} · Liber Samekh`;
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('active', a.getAttribute('data-r') === (r.nav ?? '')));
  try { const c = await r.render(root, new URLSearchParams(q ?? '')); if (typeof c === 'function') cleanup = c as () => void; }
  catch (e) { console.error(e); root.innerHTML = `<div class="panel"><h2>Something went wrong</h2><p class="mono">${String((e as Error).message ?? e)}</p></div>`; }
  window.scrollTo(0, 0);
}
function nav() {
  document.getElementById('tabs')!.innerHTML = NAV.map((k) => `<a href="#/${k}" data-r="${k}">${NAV_ICON[k]}${LABEL[k]}</a>`).join('') + `<a href="#/settings" data-r="settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>Settings</a>`;
}
function stars() {
  const c = document.getElementById('stars') as HTMLCanvasElement, g = c.getContext('2d')!;
  const pts = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.1 + 0.2, p: Math.random() * 6.28 }));
  const draw = (t: number) => {
    const dpr = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * dpr; c.height = innerHeight * dpr; g.scale(dpr, dpr);
    for (const s of pts) { g.globalAlpha = app.settings.reducedMotion ? 0.5 : 0.35 + 0.25 * Math.sin(t / 4000 + s.p); g.fillStyle = '#E8D9BB'; g.beginPath(); g.arc(s.x * innerWidth, s.y * innerHeight, s.r, 0, 6.29); g.fill(); }
  };
  let last = 0; const loop = (t: number) => { if (t - last > 200) { draw(t); last = t; } if (!app.settings.reducedMotion) requestAnimationFrame(loop); };
  requestAnimationFrame(loop); addEventListener('resize', () => draw(performance.now()));
}
async function boot() {
  document.documentElement.classList.toggle('reduced-motion', app.settings.reducedMotion);
  nav(); stars(); app.events.on('toast', toast);
  addEventListener('hashchange', () => void route());
  try { const rec = await recoverIncomplete(app.store, null); if (rec.length) toast(`Recovered ${rec.length} interrupted recording(s) from disk.`); } catch (e) { console.error(e); }
  void app.refreshLocation();
  await route();
}
void boot();
