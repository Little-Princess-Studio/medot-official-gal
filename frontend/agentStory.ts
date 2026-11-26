import { exists } from '@tauri-apps/plugin-fs';
import type { ToolDefinition, ToolInvocationContext } from '@core/agent/ToolRegistry';
import { useDatabaseStore } from '@core/store/useDatabaseStore';
import { useProjectStore } from '@core/store/useProjectStore';
import { joinPaths, normalizePath } from '@core/utils/path';

export interface DialogueChoice {
  id: string;
  source: string;
  target: string;
  text: string;
  order: number;
}

type Rows = Record<string, Record<string, unknown>>;
interface StoryData { characters: Rows; scenes: Rows; dialogue: Rows; choices: Rows }
const hasRow = (rows: Rows, id: string): boolean => Object.prototype.hasOwnProperty.call(rows, id);

/** Choices override the ordered next line; lines without choices continue within their scene. */
export function inspectGalStory(data: StoryData, entryId: unknown) {
  const violations: string[] = [];
  if (typeof entryId !== 'string' || !hasRow(data.dialogue, entryId)) violations.push('Entry dialogue does not exist');
  for (const [id, row] of Object.entries(data.dialogue)) {
    if (typeof row.scene !== 'string' || !hasRow(data.scenes, row.scene)) violations.push(`dialogue.${id}.scene references missing scene`);
    if (row.speaker !== undefined && row.speaker !== '' && (typeof row.speaker !== 'string' || !hasRow(data.characters, row.speaker))) violations.push(`dialogue.${id}.speaker references missing character`);
    if (typeof row.text !== 'string' || !row.text.trim() || typeof row.order !== 'number' || !Number.isFinite(row.order)) violations.push(`dialogue.${id} has invalid text/order`);
  }
  const outgoing = new Map<string, string[]>();
  const orders = new Set<string>();
  for (const [id, choice] of Object.entries(data.choices)) {
    if (typeof choice.source !== 'string' || !hasRow(data.dialogue, choice.source)
      || typeof choice.target !== 'string' || !hasRow(data.dialogue, choice.target)) { violations.push(`choices.${id} references missing dialogue`); continue; }
    if (choice.id !== id || typeof choice.text !== 'string' || !choice.text.trim() || typeof choice.order !== 'number' || !Number.isInteger(choice.order) || choice.order < 0) violations.push(`choices.${id} has invalid id/text/order`);
    const orderKey = JSON.stringify([choice.source, choice.order]);
    if (orders.has(orderKey)) violations.push(`choices.${id} duplicates source order`);
    orders.add(orderKey);
    const targets = outgoing.get(choice.source) ?? [];
    targets.push(choice.target);
    outgoing.set(choice.source, targets);
  }
  for (const scene of Object.keys(data.scenes)) {
    const lines = Object.entries(data.dialogue).filter(([, row]) => row.scene === scene).sort((a, b) => Number(a[1].order) - Number(b[1].order) || a[0].localeCompare(b[0]));
    for (let index = 0; index + 1 < lines.length; index++) {
      const source = lines[index]?.[0]; const target = lines[index + 1]?.[0];
      if (source && target && !outgoing.has(source)) outgoing.set(source, [target]);
    }
  }
  const reachable = new Set<string>();
  const pending = typeof entryId === 'string' ? [entryId] : [];
  while (pending.length) {
    const id = pending.pop();
    if (!id || reachable.has(id) || !hasRow(data.dialogue, id)) continue;
    reachable.add(id);
    for (const target of outgoing.get(id) ?? []) pending.push(target);
  }
  const unreachable = Object.keys(data.dialogue).filter((id) => !reachable.has(id));
  violations.push(...unreachable.map((id) => `Unreachable dialogue: ${id}`));
  return { violations, reachable: [...reachable], unreachable };
}

export function createGalStoryTools(projectPath: string): ToolDefinition[] {
  const store = useProjectStore();
  const database = useDatabaseStore();
  const project = store.project;
  const activeMap = store.currentMapId;
  let state = '';
  let token = '';
  const current = (context?: ToolInvocationContext): void => {
    if (context?.signal?.aborted || context?.isCurrentProject?.() === false || store.project !== project
      || store.currentMapId !== activeMap || normalizePath(project.projectPath) !== normalizePath(projectPath)) throw new Error('Story project or active map changed');
  };
  const snapshot = (): StoryData => JSON.parse(JSON.stringify({
    characters: database.database.characters ?? {}, scenes: database.database.scenes ?? {},
    dialogue: database.database.dialogue ?? {}, choices: database.database.choices ?? {}
  })) as StoryData;
  const revision = (): string => {
    const next = JSON.stringify([store.resourceVersion, snapshot()]);
    if (next !== state) { state = next; token = crypto.randomUUID(); }
    return token;
  };
  const validate = async (data: StoryData, entryId: unknown) => {
    const { violations, reachable, unreachable } = inspectGalStory(data, entryId);
    let assetsChecked = 0;
    for (const [table, fields] of [['characters', ['portrait']], ['scenes', ['background', 'music']], ['dialogue', ['voice']]] as const) {
      for (const [id, row] of Object.entries(data[table])) for (const field of fields) {
        const path = row[field];
        if (path === undefined || path === '') continue;
        if (typeof path !== 'string' || path.includes('\\') || path.startsWith('/') || path.includes(':') || path.split('/').some((part) => !part || part === '..' || part === '.')) {
          violations.push(`${table}.${id}.${field} must be a project-relative asset path`); continue;
        }
        assetsChecked++;
        if (!await exists(normalizePath(joinPaths(projectPath, path)))) violations.push(`${table}.${id}.${field} asset is missing: ${path}`);
      }
    }
    return { ok: violations.length === 0, violations, reachable, unreachable, assetsChecked, runtimeVerified: false };
  };
  return [
    { name: 'official-gal.story.read', effect: 'read', description: 'Read GAL story rows and a revision. Choice edges override sequential dialogue order within a scene; no runtime is supplied.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      async invoke(_args, context) { current(context); return { revision: revision(), ...snapshot(), runtimeVerified: false }; } },
    { name: 'official-gal.story.branch', effect: 'edit', description: 'Add at least two explicit choice edges to existing dialogue at an exact revision. Preserves other rows and remains in editor memory for normal project database save.',
      inputSchema: { type: 'object', properties: { expectedRevision: { type: 'string' }, source: { type: 'string' }, entryId: { type: 'string' }, choices: { type: 'array', minItems: 2, items: { type: 'object', properties: { id: { type: 'string' }, target: { type: 'string' }, text: { type: 'string' } }, required: ['id', 'target', 'text'], additionalProperties: false } } }, required: ['expectedRevision', 'source', 'entryId', 'choices'], additionalProperties: false },
      async invoke(args, context) {
        current(context);
        const expected = revision();
        if (args.expectedRevision !== expected) throw new Error('Story revision changed; read again');
        const data = snapshot();
        if (typeof args.source !== 'string' || !data.dialogue[args.source] || !Array.isArray(args.choices) || args.choices.length < 2) throw new Error('Existing source dialogue and at least two choices are required');
        if (Object.values(data.choices).some((choice) => choice.source === args.source)) throw new Error('Source already has choices');
        const added: DialogueChoice[] = [];
        for (const [order, value] of args.choices.entries()) {
          if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid choice');
          const choice = value as Record<string, unknown>;
          if (typeof choice.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(choice.id) || Object.prototype.hasOwnProperty.call(data.choices, choice.id)
            || typeof choice.target !== 'string' || !data.dialogue[choice.target] || typeof choice.text !== 'string' || !choice.text.trim()) throw new Error('Invalid choice id, target or text');
          const row = { id: choice.id, source: args.source, target: choice.target, text: choice.text, order };
          data.choices[row.id] = row;
          added.push(row);
        }
        const report = await validate(data, args.entryId);
        current(context);
        if (revision() !== expected) throw new Error('Story revision changed during validation');
        if (!report.ok) throw new Error(report.violations.join('; '));
        for (const choice of added) database.setRow('choices', choice.id, { ...choice });
        store.bumpResourceVersion();
        return { choices: added, revision: revision(), persisted: false, runtimeVerified: false };
      } },
    { name: 'official-gal.story.validate', effect: 'read', description: 'Validate choice and scene/character references, reachability from an explicit entry, and referenced asset existence. Does not verify engine execution.',
      inputSchema: { type: 'object', properties: { entryId: { type: 'string' } }, required: ['entryId'], additionalProperties: false },
      async invoke(args, context) { current(context); const captured = revision(); const report = await validate(snapshot(), args.entryId); current(context); if (revision() !== captured) throw new Error('Story revision changed during validation'); return { ...report, revision: captured }; } }
  ];
}
