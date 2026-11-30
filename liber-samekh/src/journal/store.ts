import { uuid } from '../core/util';
import type { FileStore } from '../session/filestore';

/**
 * Liber Actionum — the practitioner's diary.  Local and private by default: stored in
 * app-private storage, never uploaded, included in an export only when the user ticks it.
 * Entries are the user's own observations; the app never interprets them as
 * communications from any being.
 */
export interface JournalEntry {
  id: string; createdUtc: string; updatedUtc: string; date: string; sessionId: string | null;
  intention: string; passages: string[]; imagery: string; thoughts: string; emotion: string; sensations: string;
  insights: string; experiences: string; alternatives: string; certainty: number | null; actions: string; followUp: string;
  markers: { onset_s: number; text: string }[];
}
export const blankEntry = (sessionId: string | null = null): JournalEntry => ({
  id: uuid(), createdUtc: new Date().toISOString(), updatedUtc: new Date().toISOString(), date: new Date().toISOString().slice(0, 10), sessionId,
  intention: '', passages: [], imagery: '', thoughts: '', emotion: '', sensations: '', insights: '', experiences: '', alternatives: '', certainty: null, actions: '', followUp: '', markers: [],
});
export const JOURNAL_FIELDS: [keyof JournalEntry, string, string][] = [
  ['intention', 'Session intention', 'What did you set out to study or practise?'],
  ['imagery', 'Subjective imagery', 'Images that arose, in your own words.'],
  ['thoughts', 'Thoughts', ''], ['emotion', 'Emotional state', ''], ['sensations', 'Physical sensations', ''],
  ['insights', 'Insights', ''], ['experiences', 'Perceived experiences', 'Describe what you perceived, as perceived.'],
  ['alternatives', 'Alternative interpretations', 'Ordinary explanations worth considering (fatigue, expectation, imagination, memory…).'],
  ['actions', 'Practical actions', 'Ordinary next steps. Do not base medical, financial or other consequential decisions on perceived communications.'],
  ['followUp', 'Subsequent observations', 'Add later.'],
];
export class Journal {
  constructor(private store: FileStore) {}
  async all(): Promise<JournalEntry[]> { const t = await this.store.readText('journal/entries.json'); return (t ? (JSON.parse(t) as JournalEntry[]) : []).sort((a, b) => b.createdUtc.localeCompare(a.createdUtc)); }
  async save(e: JournalEntry) { const all = await this.all(); e.updatedUtc = new Date().toISOString(); const i = all.findIndex((x) => x.id === e.id); if (i >= 0) all[i] = e; else all.push(e); await this.store.write('journal/entries.json', JSON.stringify(all, null, 1)); }
  async remove(id: string) { await this.store.write('journal/entries.json', JSON.stringify((await this.all()).filter((e) => e.id !== id), null, 1)); }
  async forSession(id: string) { return (await this.all()).filter((e) => e.sessionId === id); }
}
