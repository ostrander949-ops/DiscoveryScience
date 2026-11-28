// Renders the launcher icon, splash and Google Play graphics from computed SVG geometry.
// node tools/make_graphics.cjs   (uses the pre-installed Playwright Chromium)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const P = (r, deg) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)];
const penta = [0, 72, 144, 216, 288].map((a) => P(1, a));
const star = (s) => [0, 2, 4, 1, 3, 0].map((i) => `${(penta[i][0] * s).toFixed(4)},${(penta[i][1] * s).toFixed(4)}`).join(' ');
const ticks = Array.from({ length: 72 }, (_, i) => { const a = P(0.98, i * 5), b = P(i % 18 === 0 ? 0.86 : 0.93, i * 5); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#C7A568" stroke-width="${i % 18 === 0 ? 0.014 : 0.005}"/>`; }).join('');
const quarters = [[90, '#EACB70'], [180, '#C8402E'], [270, '#4C7FD0'], [0, '#4FA36A']].map(([b, c]) => { const p = P(0.8, b); return `<circle cx="${p[0]}" cy="${p[1]}" r="0.055" fill="${c}"/>`; }).join('');
const seal = (bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.25 -1.25 2.5 2.5">${bg ? `<rect x="-1.25" y="-1.25" width="2.5" height="2.5" fill="#050509"/><circle r="1.25" fill="url(#g)"/>` : ''}<defs><radialGradient id="g"><stop offset="0" stop-color="#1b1b44"/><stop offset="1" stop-color="#050509"/></radialGradient></defs>
<circle r="1" fill="none" stroke="#C7A568" stroke-width="0.03"/><circle r="0.8" fill="none" stroke="#C7A568" stroke-width="0.008"/>${ticks}${quarters}<polygon points="${star(0.62)}" fill="none" stroke="#8064BC" stroke-width="0.04" stroke-linejoin="round"/><rect x="-0.06" y="-0.06" width="0.12" height="0.12" fill="none" stroke="#EACB70" stroke-width="0.02"/></svg>`;
const fgOnly = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1.65 -1.65 3.3 3.3"><circle r="1" fill="none" stroke="#C7A568" stroke-width="0.05"/>${quarters}<polygon points="${star(0.62)}" fill="none" stroke="#8064BC" stroke-width="0.06" stroke-linejoin="round"/><rect x="-0.07" y="-0.07" width="0.14" height="0.14" fill="none" stroke="#EACB70" stroke-width="0.03"/></svg>`;
const feature = () => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500"><defs><radialGradient id="g" cx="0.25" cy="0.5" r="0.8"><stop offset="0" stop-color="#1b1b44"/><stop offset="1" stop-color="#050509"/></radialGradient></defs><rect width="1024" height="500" fill="url(#g)"/>
<g transform="translate(250 250) scale(190)">${seal(false).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
<text x="500" y="215" font-family="Cormorant Garamond, Georgia, serif" font-size="64" fill="#EACB70" letter-spacing="4">LIBER SAMEKH</text>
<text x="502" y="268" font-family="Cormorant Garamond, Georgia, serif" font-style="italic" font-size="30" fill="#E8D9BB">The Bornless One</text>
<text x="502" y="318" font-family="Inter, sans-serif" font-size="20" fill="#C7A568">A study edition with a personal EEG research laboratory</text>
<text x="502" y="352" font-family="Inter, sans-serif" font-size="16" fill="#a99d84">Discovery Science, Inc.</text></svg>`;
(async () => {
  const b = await chromium.launch(); const page = await b.newPage();
  const render = async (svg, w, h, out, transparent = false) => { await page.setViewportSize({ width: w, height: h }); await page.setContent(`<html><body style="margin:0;background:${transparent ? 'transparent' : '#050509'}">${svg.replace('<svg ', `<svg width="${w}" height="${h}" `)}</body></html>`); await page.screenshot({ path: out, omitBackground: transparent }); };
  const res = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(sizes)) {
    await render(seal(true), s, s, path.join(res, `mipmap-${d}`, 'ic_launcher.png'));
    await render(seal(true), s, s, path.join(res, `mipmap-${d}`, 'ic_launcher_round.png'));
    await render(fgOnly(), Math.round(s * 2.25), Math.round(s * 2.25), path.join(res, `mipmap-${d}`, 'ic_launcher_foreground.png'), true);
  }
  for (const dir of fs.readdirSync(res).filter((x) => x.startsWith('drawable'))) {
    const f = path.join(res, dir, 'splash.png'); if (!fs.existsSync(f)) continue;
    const dims = await page.evaluate(async (src) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = src; }), 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
    const [w, h] = dims; const s = Math.min(w, h) * 0.45;
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0;background:#050509;display:flex;align-items:center;justify-content:center;height:${h}px">${seal(false).replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`);
    await page.screenshot({ path: f });
  }
  const g = path.join(__dirname, '..', 'store', 'graphics');
  await render(seal(true), 512, 512, path.join(g, 'icon-512.png'));
  await render(feature(), 1024, 500, path.join(g, 'feature-graphic-1024x500.png'));
  fs.writeFileSync(path.join(g, 'icon.svg'), seal(true));
  await b.close(); console.log('graphics written');
})();
