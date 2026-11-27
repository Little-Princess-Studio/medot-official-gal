import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pluginRegistry as registry } from '@core/plugins/core/PluginRegistry';
import { listVerificationRunners, unregisterVerificationRunners } from '@core/plugins/core/verificationRunners';
import { useDatabaseStore } from '@core/store/useDatabaseStore';
import { useProjectStore } from '@core/store/useProjectStore';
import { registerGalVerificationRunners } from './verificationRunner';

const pluginId = 'official-gal';
const templateId = 'gal';
const projectPath = '/game';
const runners = () => listVerificationRunners(templateId, 'unit');

beforeEach(() => {
  setActivePinia(createPinia());
  Object.assign(useProjectStore().project, { projectPath, templateId });
  registerGalVerificationRunners();
});

afterEach(() => {
  registry.unregister(pluginId);
  unregisterVerificationRunners(pluginId);
  vi.restoreAllMocks();
});

function run(signal?: AbortSignal, args?: Record<string, unknown>, onCleanup = vi.fn()) {
  const runner = runners()[0];
  if (!runner) throw new Error('Verification runner was not registered');
  return runner.run({ project: useProjectStore().project, projectPath, timeoutMs: 1000, signal, args, onCleanup });
}

it('discovers the unit runner and removes it on plugin cleanup', async () => {
  expect(runners()).toMatchObject([{ pluginId, templateId, kind: 'unit' }]);
  expect(await registry.register({ id: pluginId, name: 'Gal', version: '1.0.0', author: 'Medot',
    category: 'built-in', executionOnly: true }, new Map(), new Map())).toBe(true);
  expect(registry.unregister(pluginId)).toBe(true);
  expect(runners()).toEqual([]);
  registerGalVerificationRunners();
  unregisterVerificationRunners(pluginId);
  expect(runners()).toEqual([]);
});

it('rejects a canceled request before reading project data', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(run(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
});

function setStory() {
  const database = useDatabaseStore();
  database.database = {
    characters: { guide: { id: 'guide', name: 'Guide' } },
    scenes: { intro: { id: 'intro' }, end: { id: 'end' } },
    dialogue: {
      entry: { id: 'entry', scene: 'intro', speaker: 'guide', order: 0, text: 'Hello' },
      next: { id: 'next', scene: 'intro', order: 1, text: 'Ready?' },
      finale: { id: 'finale', scene: 'end', order: 2, text: 'The end' }
    },
    choices: { finish: { id: 'finish', source: 'next', target: 'finale', text: 'Continue', order: 0 } }
  };
  return database;
}

it('passes valid references and reachable dialogue from the first line without editing the story', async () => {
  const database = setStory();
  const before = JSON.stringify(database.database);
  expect(await run()).toMatchObject({ status: 'passed', evidence: { channel: 'unit', targetRef: 'gal:dialogue:entry', passed: true } });
  expect(JSON.stringify(database.database)).toBe(before);
});

it('reports bad references, duplicate choice order, blank text and unreachable lines', async () => {
  const database = setStory();
  database.database.dialogue = {
    ...database.database.dialogue,
    entry: { id: 'entry', scene: 'intro', order: 0, text: '  ', speaker: 'unknown' },
    finale: { id: 'finale', scene: 'missing', order: 2, text: 'Goodbye' }
  };
  database.database.choices = {
    ...database.database.choices,
    skip: { id: 'skip', source: 'entry', target: 'finale', text: 'Skip', order: 0 },
    again: { id: 'again', source: 'entry', target: 'entry', text: 'Again', order: 0 },
    broken: { id: 'broken', source: 'entry', target: 'missing', text: 'Broken', order: 1 }
  };
  const outcome = await run(undefined, { entryId: 'entry' });
  expect(outcome).toMatchObject({ status: 'failed', evidence: { passed: false } });
  const detail = outcome.evidence.assertions.find(assertion => assertion.id === 'story-integrity')?.detail;
  expect(detail).toContain('speaker references missing character');
  expect(detail).toContain('scene references missing scene');
  expect(detail).toContain('invalid text/order');
  expect(detail).toContain('duplicates source order');
  expect(detail).toContain('references missing dialogue');
  expect(detail).toContain('Unreachable dialogue: next');
});
