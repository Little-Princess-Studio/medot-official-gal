import { pluginRegistry } from '@core/plugins/core/PluginRegistry';
import type { PluginManifest } from '@core/plugins/types';
import manifest from './manifest.json';
import { scaffoldGalProject } from './scaffold';

export function registerOfficialGalPlugin(): boolean | Promise<boolean> {
  return pluginRegistry.register(
    { ...manifest, category: 'built-in' } satisfies PluginManifest,
    new Map(),
    new Map(),
    '',
    new Map(),
    new Map([['scaffoldGalProject', scaffoldGalProject]])
  );
}

export default registerOfficialGalPlugin;
