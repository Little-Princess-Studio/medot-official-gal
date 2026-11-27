import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import type { PluginManifest } from '@core/plugins/types';
import manifest from './manifest.json';
import { scaffoldGalGodot, scaffoldGalProject } from './scaffold';
import GodotCreationOptions from './GodotCreationOptions.vue';
import { registerGalRunProvider } from './projectRun';
import { registerGalAgentTools } from './agentTools';
import { registerGalVerificationRunners } from './verificationRunner';

export function registerGalRuntime(): void {
  registerGalRunProvider();
  registerGalAgentTools();
  registerGalVerificationRunners();
}
export { GodotCreationOptions };
export { registerGalRunProvider };

export function registerOfficialGalPlugin(): boolean | Promise<boolean> {
  registerGalRuntime();
  return pluginRegistry.register(
    { ...manifest, category: 'built-in' } as PluginManifest,
    new Map([['GodotCreationOptions', GodotCreationOptions]]),
    new Map(),
    '',
    new Map(),
    new Map([['scaffoldGalProject', scaffoldGalProject]]),
    new Map(),
    new Map(),
    new Map([['scaffoldGalGodot', scaffoldGalGodot]])
  );
}

export { scaffoldGalGodot, scaffoldGalProject };
export { GODOT_PROJECT_DATA_README, GODOT_PROJECT_DATA_SOURCE } from './godotAdapter';
export default registerOfficialGalPlugin;
