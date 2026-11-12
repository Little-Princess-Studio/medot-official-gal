import { exists } from '@tauri-apps/plugin-fs';
import { registerProjectRunProvider } from '@core/services/projectRun';
import { joinPaths } from '@core/utils/path';

export function registerGalRunProvider(): void {
  registerProjectRunProvider('official-gal', 'gal', async (project) => {
    if (project.settings?.backendEngineId !== 'godot-gal') return [];
    const executable = project.settings.runtimeExecutables?.['godot-gal'] ?? '';
    const hasProject = await exists(joinPaths(project.projectPath, 'project.godot'));
    return [{ id: 'godot-gal', label: 'Godot', executable, args: ['--path', project.projectPath], workingDirectory: project.projectPath,
      ...(!hasProject ? { unavailableReason: 'Add a Godot project using the template data adapter before running.' } : !executable ? { unavailableReason: 'Select a Godot executable.' } : {}) }];
  });
}
