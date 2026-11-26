import { registerVerificationRunner } from '@core/plugins/core/verificationRunners';
import { useDatabaseStore } from '@core/store/useDatabaseStore';
import { inspectGalStory } from './agentStory';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function registerGalVerificationRunners(): void {
  registerVerificationRunner({
    id: 'official-gal.unit.story',
    kind: 'unit',
    templateId: 'gal',
    pluginId: 'official-gal',
    label: 'GAL story integrity',
    description: 'Check story references, choice order, dialogue text and reachability. Pass args.entryId to select a dialogue entry.',
    async run({ target, args, signal }) {
      // Synchronous checks acquire no resources that require onCleanup.
      signal?.throwIfAborted();
      const database = useDatabaseStore().database;
      const rowErrors: string[] = [];
      const rows = (table: string): Record<string, Record<string, unknown>> => {
        const source = database[table];
        if (!isRecord(source)) {
          rowErrors.push(`${table}: missing or malformed table`);
          return {};
        }
        const valid: [string, Record<string, unknown>][] = [];
        for (const [id, row] of Object.entries(source)) {
          if (!id.trim() || !isRecord(row) || row.id !== id) rowErrors.push(`${table}.${id}: malformed row or mismatched id`);
          else valid.push([id, row]);
        }
        return Object.fromEntries(valid);
      };
      const data = { characters: rows('characters'), scenes: rows('scenes'), dialogue: rows('dialogue'), choices: rows('choices') };
      const firstLine = Object.entries(data.dialogue).sort(([aId, a], [bId, b]) => {
        const order = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : Infinity;
        return order(a.order) - order(b.order) || aId.localeCompare(bId);
      })[0]?.[0];
      const entry = args?.entryId === undefined ? firstLine : args.entryId;
      const { violations } = inspectGalStory(data, entry);
      signal?.throwIfAborted();
      const assertions = [
        { id: 'story-tables', label: 'Story tables and row identities', passed: rowErrors.length === 0,
          ...(rowErrors.length ? { detail: rowErrors.join('; ').slice(0, 2048) } : {}) },
        { id: 'story-integrity', label: 'Dialogue references, text, choice order, and reachability', passed: violations.length === 0,
          ...(violations.length ? { detail: violations.join('; ').slice(0, 2048) } : {}) }
      ];
      const passed = assertions.every((assertion) => assertion.passed);
      return {
        status: passed ? 'passed' : 'failed',
        summary: passed ? 'GAL story integrity checks passed.' : 'GAL story integrity checks failed.',
        evidence: { channel: 'unit', targetRef: target ?? (typeof entry === 'string' ? `gal:dialogue:${entry}` : 'gal:story'),
          passed, assertions, limitations: ['Checks editor story data only; asset files and runtime playback are not checked.'] }
      };
    }
  });
}
