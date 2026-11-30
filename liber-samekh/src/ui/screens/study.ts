/** Study hub: the encyclopedia, one level below the practice. */
export function renderStudy(root: HTMLElement) {
  const card = (href: string, title: string, text: string) => `<a class="study-card" href="${href}"><b>${title}</b><span>${text}</span></a>`;
  root.innerHTML = `<header class="j-head"><span class="eyebrow">Study</span><h1>The text and its world</h1><p class="sub">Everything behind the rite: the complete edition, Crowley's commentary, the names, the figures and the history.</p></header>
  <div class="study-grid">
    ${card('#/liber', 'Liber Samekh', 'Points I–III, section by section, with Crowley\'s notes and provenance labels')}
    ${card('#/liber?view=names', 'The barbarous names', 'Each name with Crowley\'s gloss, its origin and a reading guide')}
    ${card('#/chamber?mode=historical', 'The circle, step by step', 'An interactive walk through the orientation of every section, with a live compass')}
    ${card('#/geometry', 'Sacred geometry', 'The pentagrams, hexagrams and Tree of Life, constructed and explained')}
    ${card('#/library', 'Scholar\'s library', 'From the Stele of Jeu to Crowley; sources, comparison and your narration recordings')}
    ${card('#/liber?view=about', 'About this edition', 'Sources, what is reproduced, and what remains unresolved')}
  </div>`;
}
