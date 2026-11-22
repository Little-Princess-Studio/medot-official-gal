// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseOfflineReaderInput, parseOfflineReaderOutput } from '../../../src/workspace/offlineReaderContract';
import { read } from './persisted';

type Input = Parameters<typeof read>[0];
const file = (relativePath: string, value: unknown): Input['files'][number] => {
  const content = JSON.stringify(value);
  return { relativePath, content, sha256: createHash('sha256').update(content).digest('hex') };
};
const project = { workspaceId: '00000000-0000-4000-8000-000000000001', projectInstanceId: '00000000-0000-4000-8000-000000000002' };
const input = (kind: string, ...files: Input['files']) => parseOfflineReaderInput({ readerContractMajor: 1,
  project, providerId: 'official-gal', kind, dataFormatVersion: 'medot-json.v1', files });
async function readValidated(request: Input) {
  const parsed = parseOfflineReaderInput(request);
  return parseOfflineReaderOutput(await read(parsed), parsed);
}

describe('GAL saved projections', () => {
  it('indexes the scaffold scene plus authored dialogue and choices by saved row ID', async () => {
    const scenes = file('data/database/scenes.json', { opening: { id: 'opening', name: 'Opening Scene', background: '', music: '' } });
    const dialogue = file('data/database/dialogue.json', { greeting: { id: 'greeting', scene: 'opening', order: 1, speaker: 'guide', text: 'Follow me.' } });
    const choices = file('data/database/choices.json', { leave: { id: 'leave', source: 'greeting', target: 'exit', order: 2, text: 'Leave.' } });
    expect((await readValidated(input('database', scenes, dialogue, choices))).summaries).toMatchObject([
      { locator: { objectKey: '["choices","leave"]' }, summary: 'Leave.' },
      { locator: { objectKey: '["dialogue","greeting"]' }, summary: 'Follow me.' },
      { locator: { objectKey: '["scenes","opening"]' }, title: 'Opening Scene' }
    ]);
    expect((await readValidated(input('text', scenes, dialogue, choices))).summaries.map(entry => entry.locator.objectKey))
      .toEqual(['["choices","leave","text"]', '["dialogue","greeting","text"]']);
  });

  it('returns every row through pages constrained by UTF-8 bytes and the summary cap', async () => {
    const rowIds = Array.from({ length: 121 }, (_, i) => String(i).padStart(3, '0'));
    const text = 'さ'.repeat(500);
    const build = (long: boolean) => file('data/database/dialogue.json', Object.fromEntries(rowIds.map((id, order) => [id, {
      id, scene: 'opening', order, text: long ? text : 'Yes.'
    }])));
    for (const long of [false, true]) {
      const request = input('text', build(long), file('data/database/choices.json', {}));
      const found: string[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 10; page++) {
        const result = await readValidated({ ...request, files: [...request.files].reverse(), ...(cursor ? { cursor } : {}) });
        expect(Buffer.byteLength(JSON.stringify(result))).toBeLessThanOrEqual(64 * 1024);
        expect(result.summaries.length).toBeLessThanOrEqual(50);
        if (page === 0) {
          expect(result.nextCursor).toBeDefined();
          expect(result.summaries.length < 50).toBe(long);
        }
        found.push(...result.summaries.map(entry => String(entry.locator.hints?.rowId)));
        cursor = result.nextCursor;
        if (!cursor) break;
      }
      expect(cursor).toBeUndefined();
      expect(found).toEqual(rowIds);
    }
  });

  it('rejects a cursor from a different kind, project or snapshot hash', async () => {
    const rows = file('data/database/dialogue.json', Object.fromEntries(Array.from({ length: 51 }, (_, i) => [i, { id: String(i), scene: 'opening', order: i, text: 'Yes.' }])));
    const request = input('text', rows);
    const { nextCursor: cursor } = await readValidated(request);
    expect(cursor).toBeDefined();
    const updated = { ...rows, content: rows.content.replace('Yes.', 'No.') };
    const updatedHash = createHash('sha256').update(updated.content).digest('hex');
    for (const stale of [{ ...request, kind: 'database' }, { ...request, project: { ...project, projectInstanceId: project.workspaceId } },
      { ...request, files: [{ ...updated, sha256: updatedHash }] }]) {
      await expect(read({ ...stale, cursor })).rejects.toMatchObject({ code: 'invalidCursor' });
    }
    await expect(read({ ...request, cursor: 'not-a-cursor' })).rejects.toMatchObject({ code: 'invalidCursor' });
  });
});
