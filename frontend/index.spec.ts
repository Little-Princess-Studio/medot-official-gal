import { mkdtemp, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import { createProjectFromTemplate, listProjectEngines, listTemplates } from '@core/services/projectTemplate';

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
import manifest from './manifest.json';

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
    const slash = (value: string): string => value.replace(/\\/g, '/');
    expect(project.assetConfig).toMatchObject({
      dataDir: slash(`${target}/data`),
      pluginsDir: slash(`${target}/plugins`),
      tilesetsDir: ''
    });
    expect(JSON.parse(await readFile(join(target, 'editor_project.json'), 'utf8'))).toEqual(project);
    const schema = JSON.parse(await readFile(join(target, 'Config/schema/gal.schema.json'), 'utf8'));
    expect(schema.tables.map((table: { id: string }) => table.id)).toEqual(['characters', 'scenes', 'dialogue', 'choices']);
    expect(schema.tables[2].fields.find((field: { name: string }) => field.name === 'scene').ref.table).toBe('scenes');
    expect(JSON.parse(await readFile(join(target, 'data/database/scenes.json'), 'utf8'))).toEqual({ opening: { id: 'opening', name: 'Opening Scene', background: '', music: '' } });
    expect(JSON.parse(await readFile(join(target, 'data/database/dialogue.json'), 'utf8'))).toEqual({});
    expect(JSON.parse(await readFile(join(target, 'data/database/characters.json'), 'utf8'))).toEqual({});
    expect(JSON.parse(await readFile(join(target, 'data/database/choices.json'), 'utf8'))).toEqual({});
    expect(await readdir(join(target, 'images'))).toEqual(['backgrounds', 'portraits']);
    expect(await readdir(join(target, 'audio'))).toEqual(['music', 'voices']);
    expect(listTemplates().map((template) => ({ id: template.id, name: template.name }))).toEqual([{ id: 'gal', name: 'GAL Project' }]);
    expect(pluginRegistry.getAllPlugins().map((plugin) => plugin.id)).toEqual(['official-gal']);
  });

  it('registers and installs only a Godot data adapter when godot-gal is selected', async () => {
    const root = await mkdtemp(join(tmpdir(), 'medot-gal-godot-'));
    roots.push(root);
    const target = join(root, 'novel');
    await registerOfficialGalPlugin();

    expect(manifest.contributes?.projectEngines?.map((engine) => engine.id)).toEqual(['godot-gal']);
    expect(listProjectEngines('gal').map((engine) => engine.id)).toEqual(['godot-gal']);

    const project = await createProjectFromTemplate(target, 'gal', 'godot-gal', undefined, { executable: '/engine/Godot' });

    expect(project.templateId).toBe('gal');
    expect((await readdir(join(target, 'godot'))).sort()).toEqual(['README.md', 'medot_project_data.gd']);
    await expect(readFile(join(target, 'project.godot'), 'utf8')).rejects.toThrow();
    expect(project).toMatchObject({ settings: { backendEngineId: 'godot-gal', lastRunTargetId: 'godot-gal', runtimeExecutables: { 'godot-gal': '/engine/Godot' } } });
  });

  it('rejects a populated target without overwriting project contents', async () => {
    const root = await mkdtemp(join(tmpdir(), 'medot-gal-nonempty-'));
    roots.push(root);
    await mkdir(join(root, 'existing'));
    await registerOfficialGalPlugin();

    await expect(createProjectFromTemplate(root, 'gal')).rejects.toThrow('must be empty');
    expect(await readdir(root)).toEqual(['existing']);
  });

  it('removes its scaffold from the available templates when unregistered', async () => {
    await registerOfficialGalPlugin();
    pluginRegistry.unregister('official-gal');
    expect(listTemplates()).toEqual([]);
    await expect(createProjectFromTemplate('/unused', 'gal')).rejects.toThrow('Unknown template');
  });
});
