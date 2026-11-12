import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import type { PluginManifest } from '@core/plugins/types';
import manifest from './manifest.json';
import { scaffoldGalGodot, scaffoldGalProject } from './scaffold';

export function registerOfficialGalPlugin(): boolean | Promise<boolean> {
  return pluginRegistry.register(
    { ...manifest, category: 'built-in' } satisfies PluginManifest,
    new Map(),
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
