import { app } from '../../app/state';
import { NOT_DRAWN, SYMBOLS, toSvg } from '../../geometry/symbols';
import { FileSink, shareFile } from '../../native/bridge';
import { esc, tag, toast } from '../dom';

export function renderGeometry(root: HTMLElement, params: URLSearchParams) {
  const id = params.get('id') ?? SYMBOLS[0].id; const sym = SYMBOLS.find((s) => s.id === id) ?? SYMBOLS[0];
  let scale = 1, tx = 0, ty = 0, progress = 1, raf = 0;
  root.innerHTML = `<h1>Sacred Geometry</h1>
    <div class="panel"><div class="seclist">${SYMBOLS.map((s) => `<button class="ghost ${s.id === sym.id ? 'active' : ''}" data-id="${s.id}">${esc(s.title.replace(/ \(.*\)$/, ''))}</button>`).join('')}</div></div>
    <div class="symbol-stage" id="stage" aria-label="${esc(sym.title)}"></div>
    <div class="row" style="margin-top:10px"><button id="build">Animate construction</button><button class="ghost" id="reset">Reset zoom</button>
      <label class="inline"><input type="checkbox" id="labels" ${app.settings.showLabels ? 'checked' : ''}> Labels</label><label class="inline"><input type="checkbox" id="colour" ${app.settings.colourCorrespondences ? 'checked' : ''}> Colour correspondences</label>
      <button class="ghost" id="svg">Export SVG</button><button class="ghost" id="png">Export PNG (4096 px)</button></div>
    <div class="panel"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(sym.title)}</h2>${tag(sym.cls === 'supplementary' ? 'later_interpretation' : sym.cls === 'prescribed' ? 'primary_text' : 'historical_contextualization', sym.clsLabel)}</div>
      <p>${esc(sym.explanation)}</p><p class="sub">Sources: ${sym.sources.map(esc).join('; ')}</p>${sym.unresolved ? `<p class="warnbox">Unresolved: ${esc(sym.unresolved)}</p>` : ''}
      <p class="sub">All figures are constructed mathematically from coordinates (regular polygons on a unit circle); none is traced from an image or generated.</p></div>
    <div class="panel"><h3>Figures named by the text but not drawn</h3>${NOT_DRAWN.map((n) => `<p><b>${esc(n.title)}.</b> ${esc(n.reason)}</p>`).join('')}</div>`;
  root.querySelectorAll<HTMLElement>('[data-id]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/geometry?id=${b.dataset.id}`; }));
  const stage = root.querySelector('#stage') as HTMLElement;
  const draw = () => { stage.innerHTML = toSvg(sym, { progress, labels: app.settings.showLabels, colour: app.settings.colourCorrespondences }); const svg = stage.querySelector('svg')!; svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`; };
  draw();
  root.querySelector('#build')!.addEventListener('click', () => {
    if (app.settings.reducedMotion) { progress = 1; draw(); toast('Reduced motion: construction shown complete'); return; }
    const t0 = performance.now(), dur = 900 * sym.order.length; cancelAnimationFrame(raf);
    const step = () => { progress = Math.min(1, (performance.now() - t0) / dur); draw(); if (progress < 1) raf = requestAnimationFrame(step); }; step();
  });
  root.querySelector('#reset')!.addEventListener('click', () => { scale = 1; tx = ty = 0; draw(); });
  root.querySelector('#labels')!.addEventListener('change', (e) => { app.saveSettings({ showLabels: (e.target as HTMLInputElement).checked }); draw(); });
  root.querySelector('#colour')!.addEventListener('change', (e) => { app.saveSettings({ colourCorrespondences: (e.target as HTMLInputElement).checked }); draw(); });
  // pinch-to-zoom and pan (pointer events)
  const pts = new Map<number, { x: number; y: number }>(); let startDist = 0, startScale = 1, last: { x: number; y: number } | null = null;
  stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; startDist = Math.hypot(a.x - b.x, a.y - b.y); startScale = scale; } last = { x: e.clientX, y: e.clientY }; });
  stage.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; scale = Math.max(1, Math.min(12, (startScale * Math.hypot(a.x - b.x, a.y - b.y)) / (startDist || 1))); draw(); }
    else if (last && scale > 1) { tx += e.clientX - last.x; ty += e.clientY - last.y; last = { x: e.clientX, y: e.clientY }; draw(); } });
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); last = null; }; stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); scale = Math.max(1, Math.min(12, scale * (e.deltaY < 0 ? 1.15 : 0.87))); draw(); }, { passive: false });
  root.querySelector('#svg')!.addEventListener('click', async () => { const s = new FileSink(`exports/${sym.id}.svg`); await s.write(new TextEncoder().encode(toSvg(sym, { size: 4096, labels: app.settings.showLabels, colour: app.settings.colourCorrespondences, bg: '#050509' }))); await s.close(); await shareFile(s, `${sym.id}.svg`, 'image/svg+xml', sym.title); });
  root.querySelector('#png')!.addEventListener('click', async () => {
    const svg = toSvg(sym, { size: 4096, labels: app.settings.showLabels, colour: app.settings.colourCorrespondences, bg: '#050509' });
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 4096; c.getContext('2d')!.drawImage(img, 0, 0, 4096, 4096);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    const s = new FileSink(`exports/${sym.id}.png`); await s.write(new Uint8Array(await blob.arrayBuffer())); await s.close(); await shareFile(s, `${sym.id}.png`, 'image/png', sym.title);
  });
  return () => cancelAnimationFrame(raf);
}
