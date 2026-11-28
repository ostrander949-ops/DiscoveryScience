import { polar, PENTA } from '../../geometry/symbols';

/** The opening seal: a ceremonial circle with the four quarter colours of Liber Samekh and a Spirit pentagram. Computed geometry. */
export function sealSvg(reduced: boolean): string {
  const ring = (r: number, w: number, c: string, extra = '') => `<circle r="${r}" fill="none" stroke="${c}" stroke-width="${w}" ${extra}/>`;
  const quarters = [[90, '#EACB70'], [180, '#C8402E'], [270, '#4C7FD0'], [0, '#4FA36A']] as const;
  const ticks = Array.from({ length: 72 }, (_, i) => { const a = polar(0.98, i * 5), b = polar(i % 18 === 0 ? 0.86 : 0.93, i * 5); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#C7A568" stroke-width="${i % 18 === 0 ? 0.012 : 0.004}"/>`; }).join('');
  const star = [0, 2, 4, 1, 3, 0].map((i) => PENTA[i]).map((p) => `${(p[0] * 0.62).toFixed(4)},${(p[1] * 0.62).toFixed(4)}`).join(' ');
  return `<svg viewBox="-1.05 -1.05 2.1 2.1" aria-hidden="true"><g class="${reduced ? '' : 'spin-slow'}">${ring(1, 0.012, '#C7A568')}${ring(0.8, 0.004, '#C7A568')}${ticks}</g>
    ${quarters.map(([b, c]) => { const p = polar(0.8, b); return `<circle cx="${p[0]}" cy="${p[1]}" r="0.05" fill="${c}"/>`; }).join('')}
    <polygon points="${star}" fill="none" stroke="#8064BC" stroke-width="0.02" stroke-linejoin="round"/>${ring(0.62, 0.004, '#8064BC')}
    <rect x="-0.05" y="-0.05" width="0.1" height="0.1" fill="none" stroke="#EACB70" stroke-width="0.012"/></svg>`;
}
