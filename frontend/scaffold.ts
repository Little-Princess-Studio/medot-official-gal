import { exists, mkdir, readDir } from '@tauri-apps/plugin-fs';
import type { GameProject } from '@core/store/useProjectStore';
import type { ProjectTemplateScaffoldOptions } from '@core/plugins/types';
import { safeWriteFile } from '@core/services/persistence';
import { joinPaths, normalizePath } from '@core/utils/path';
import { GODOT_PROJECT_DATA_README, GODOT_PROJECT_DATA_SOURCE } from './godotAdapter';
import { galSchema } from './schema';

export class GalScaffoldError extends Error {
  constructor(readonly targetPath: string) {
    super('New Project requires an empty target directory.');
    this.name = 'GalScaffoldError';
  }
}

/**
 * Create the editor-owned data for a GAL project.
 *
 * Data only: this stage never writes `project.godot` or any engine artifact.
 * The optional Godot engine stage installs a JSON data adapter, and core
 * persists `editor_project.json` after that stage succeeds.
 */
export async function scaffoldGalProject(
  targetPath: string,
  _options?: ProjectTemplateScaffoldOptions
): Promise<GameProject> {
  const root = normalizePath(targetPath);
  if (await exists(root) && (await readDir(root)).length > 0) {
    throw new GalScaffoldError(root);
  }
  const project: GameProject = {
    projectPath: root,
    templateId: 'gal',
    assetConfig: {
      tilesetsDir: '',
      dataDir: normalizePath(joinPaths(root, 'data')),
      pluginsDir: normalizePath(joinPaths(root, 'plugins')),
      globalTileSize: 32
    },
    maps: {}
  };

  for (const directory of ['Config/schema', 'data/database', 'data/events', 'plugins', 'images/backgrounds', 'images/portraits', 'audio/music', 'audio/voices']) {
    await mkdir(normalizePath(joinPaths(root, directory)), { recursive: true });
  }
  const documents = [
    { path: 'Config/schema/gal.schema.json', value: galSchema },
    { path: 'data/database/characters.json', value: {} },
    { path: 'data/database/scenes.json', value: { opening: { id: 'opening', name: 'Opening Scene', background: '', music: '' } } },
    { path: 'data/database/dialogue.json', value: {} },
    { path: 'data/database/choices.json', value: {} }
  ];
  for (const document of documents) {
    await safeWriteFile(normalizePath(joinPaths(root, document.path)), JSON.stringify(document.value, null, 2), root);
  }
  return project;
}

/**
 * Install the Godot 4 data adapter for a GAL project.
 *
 * This is deliberately not a visual-novel or game runtime generator: it writes
 * a typed GDScript adapter (plus usage documentation) that loads the
 * editor-owned JSON from a user-supplied root. It never writes `project.godot`
 * or a main scene.
 */
export async function scaffoldGalGodot(targetPath: string, project: GameProject, options?: ProjectTemplateScaffoldOptions): Promise<void> {
  const projectRoot = normalizePath(project.projectPath || targetPath);
  const godotDirectory = normalizePath(joinPaths(projectRoot, 'godot'));
  const executable = options?.engineOptions?.executable;
  if (typeof executable === 'string' && executable) {
    project.settings = { ...project.settings, lastRunTargetId: 'godot-gal',
      runtimeExecutables: { ...project.settings?.runtimeExecutables, 'godot-gal': executable } };
  }
  await mkdir(godotDirectory, { recursive: true });
  await safeWriteFile(
    normalizePath(joinPaths(godotDirectory, 'medot_project_data.gd')),
    GODOT_PROJECT_DATA_SOURCE,
    projectRoot
  );
  await safeWriteFile(
    normalizePath(joinPaths(godotDirectory, 'README.md')),
    GODOT_PROJECT_DATA_README,
    projectRoot
  );
}
