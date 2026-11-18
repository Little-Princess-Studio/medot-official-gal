import { createDatabaseDomainTools, registerTemplateToolProvider } from '@core/agent/templateTools';
import { createGalStoryTools } from './agentStory';

export function registerGalAgentTools(): void {
  registerTemplateToolProvider('official-gal', (projectPath) => [...createDatabaseDomainTools('official-gal.narrative', projectPath, {
    characters: { name: { type: 'string', required: true }, portrait: { type: 'string' }, color: { type: 'string' } },
    scenes: { name: { type: 'string', required: true }, background: { type: 'string' }, music: { type: 'string' } },
    dialogue: {
      scene: { type: 'string', required: true, reference: 'scenes' },
      speaker: { type: 'string', reference: 'characters' },
      order: { type: 'number', required: true, min: 0 },
      text: { type: 'string', required: true }, voice: { type: 'string' }
    }
  }), ...createGalStoryTools(projectPath)]);
}
