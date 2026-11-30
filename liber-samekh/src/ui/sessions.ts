import { app } from '../app/state';
import { analyzeSession, listSessions, loadSession, SessionSummary } from '../session/analysis';
import type { SessionManifest } from '../session/recorder';

/** Cached post-hoc summaries (sessions/<id>/summary.json), recomputed when missing. */
export async function summaryFor(id: string, force = false): Promise<SessionSummary | null> {
  if (!force) { const t = await app.store.readText(`sessions/${id}/summary.json`); if (t) try { return JSON.parse(t); } catch { /* recompute */ } }
  const s = await loadSession(app.store, id); if (!s) return null;
  const sum = analyzeSession(s, null, app.settings.zThreshold); await app.store.write(`sessions/${id}/summary.json`, JSON.stringify(sum)); return sum;
}
export async function sessionsWithSummaries(limit = 200): Promise<{ m: SessionManifest; s: SessionSummary | null }[]> {
  const ms = (await listSessions(app.store)).slice(0, limit);
  const out = []; for (const m of ms) out.push({ m, s: m.status === 'recording' && app.recorder?.id === m.sessionId ? null : await summaryFor(m.sessionId) }); return out;
}
