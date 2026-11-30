export type Listener<T> = (value: T) => void;

/** Minimal typed event emitter. */
export class Emitter<Events extends Record<string, unknown>> {
  private listeners: { [K in keyof Events]?: Set<Listener<Events[K]>> } = {};
  on<K extends keyof Events>(event: K, fn: Listener<Events[K]>): () => void {
    (this.listeners[event] ??= new Set()).add(fn);
    return () => this.listeners[event]?.delete(fn);
  }
  emit<K extends keyof Events>(event: K, value: Events[K]): void {
    this.listeners[event]?.forEach((fn) => {
      try { fn(value); } catch (e) { console.error(`listener for ${String(event)} failed`, e); }
    });
  }
  clear(): void { this.listeners = {}; }
}
