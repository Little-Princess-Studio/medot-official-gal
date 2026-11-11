import { exists, mkdir, readDir } from '@tauri-apps/plugin-fs';
import type { GameProject } from '@core/store/useProjectStore';
import { safeWriteFile } from '@core/services/persistence';
import { joinPaths, normalizePath } from '@core/utils/path';
import { galSchema } from './schema';

export class GalScaffoldError extends Error {
  constructor(readonly targetPath: string) {
    super('New Project requires an empty target directory.');
    this.name = 'GalScaffoldError';
  }
}

export async function scaffoldGalProject(targetPath: string): Promise<GameProject> {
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
    { path: 'editor_project.json', value: project }
  ];
  for (const document of documents) {
    await safeWriteFile(normalizePath(joinPaths(root, document.path)), JSON.stringify(document.value, null, 2), root);
  }
  return project;
}
