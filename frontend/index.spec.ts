import { mkdtemp, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import { createProjectFromTemplate, listTemplates } from '@core/services/projectTemplate';

vi.mock('@tauri-apps/plugin-fs', () => ({
  exists: async (path: string) => {
    try { await readdir(path); return true; }
    catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return false;
      throw error;
    }
  },
  readDir: async (path: string) => (await readdir(path)).map((name) => ({ name })),
  mkdir: async (path: string) => { await mkdir(path, { recursive: true }); }
}));

vi.mock('@core/services/persistence', async () => {
  const { writeFile } = await import('node:fs/promises');
  return { safeWriteFile: async (path: string, content: string) => { await writeFile(path, content); } };
});

import registerOfficialGalPlugin from './index';

const roots: string[] = [];

describe('official GAL project', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    pluginRegistry.clear();
  });
  afterEach(async () => {
    pluginRegistry.clear();
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  it('creates an independent GAL project with editable scene, character and dialogue data', async () => {
    const root = await mkdtemp(join(tmpdir(), 'medot-gal-'));
    roots.push(root);
    const target = join(root, 'novel');
    await registerOfficialGalPlugin();

    const project = await createProjectFromTemplate(target, 'gal');

    expect(project.templateId).toBe('gal');
    expect(project.assetConfig).toMatchObject({ dataDir: `${target}/data`, pluginsDir: `${target}/plugins`, tilesetsDir: '' });
    expect(JSON.parse(await readFile(join(target, 'editor_project.json'), 'utf8'))).toEqual(project);
    const schema = JSON.parse(await readFile(join(target, 'Config/schema/gal.schema.json'), 'utf8'));
    expect(schema.tables.map((table: { id: string }) => table.id)).toEqual(['characters', 'scenes', 'dialogue']);
    expect(schema.tables[2].fields.find((field: { name: string }) => field.name === 'scene').ref.table).toBe('scenes');
    expect(JSON.parse(await readFile(join(target, 'data/database/scenes.json'), 'utf8'))).toEqual({ opening: { id: 'opening', name: 'Opening Scene', background: '', music: '' } });
    expect(JSON.parse(await readFile(join(target, 'data/database/dialogue.json'), 'utf8'))).toEqual({});
    expect(JSON.parse(await readFile(join(target, 'data/database/characters.json'), 'utf8'))).toEqual({});
    expect(await readdir(join(target, 'images'))).toEqual(['backgrounds', 'portraits']);
    expect(await readdir(join(target, 'audio'))).toEqual(['music', 'voices']);
    expect(listTemplates().map((template) => ({ id: template.id, name: template.name }))).toEqual([{ id: 'gal', name: 'GAL Project' }]);
    expect(pluginRegistry.getAllPlugins().map((plugin) => plugin.id)).toEqual(['official-gal']);
  });

  it('rejects a populated target without overwriting project contents', async () => {
    const root = await mkdtemp(join(tmpdir(), 'medot-gal-nonempty-'));
    roots.push(root);
    await mkdir(join(root, 'existing'));
    await registerOfficialGalPlugin();

    await expect(createProjectFromTemplate(root, 'gal')).rejects.toThrow('empty target directory');
    expect(await readdir(root)).toEqual(['existing']);
  });

  it('removes its scaffold from the available templates when unregistered', async () => {
    await registerOfficialGalPlugin();
    pluginRegistry.unregister('official-gal');
    expect(listTemplates()).toEqual([]);
    await expect(createProjectFromTemplate('/unused', 'gal')).rejects.toThrow('Unknown template');
  });
});
