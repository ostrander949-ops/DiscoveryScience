import { esc } from '../core/util';
export { esc };

export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];
export function on(root: ParentNode, sel: string, ev: string, fn: (el: HTMLElement, e: Event) => void) {
  root.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, (e) => fn(el as HTMLElement, e)));
}
export const tag = (cls: string, text: string) => `<span class="tag ${esc(cls)}">${esc(text)}</span>`;
export const stat = (k: string, v: string, small = false) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v${small ? ' small' : ''}">${v}</div></div>`;

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(msg: string) {
  let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.style.display = 'block'; if (toastTimer) clearTimeout(toastTimer); toastTimer = setTimeout(() => { el!.style.display = 'none'; }, 4200);
}
export function confirmDialog(msg: string): boolean { return window.confirm(msg); }

/** Screens register a cleanup to stop timers/listeners when navigated away from. */
export type Cleanup = () => void;
export interface Screen { render(root: HTMLElement, params: URLSearchParams): Cleanup | void | Promise<Cleanup | void>; }

export const ICONS: Record<string, string> = {
  sanctum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>',
  liber: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v14"/></svg>',
  chamber: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="9"/><path d="M12 3.5l2.6 13-8.6-8h12l-8.6 8z"/></svg>',
  geometry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 3l7.5 13h-15z"/><path d="M12 21l-7.5-13h15z"/></svg>',
  lab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 12h3l2-5 3 10 3-8 2 3h5"/></svg>',
  journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 20h16M6 18V8M10 18V8M14 18V8M18 18V8M3 8l9-5 9 5z"/></svg>',
};
