import { registerTemplateSkills } from '@core/agent/templateSkills';
import { createDatabaseDomainTools, registerTemplateToolProvider } from '@core/agent/templateTools';
import { version } from '../package.json';
import { createGalStoryTools } from './agentStory';
import { registerGalVerificationRunners } from './verificationRunners';

export function registerGalAgentTools(): void {
  registerGalVerificationRunners();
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
  registerTemplateSkills('official-gal', version, [{
    id: 'story-branches',
    name: 'GAL dialogue and story branches',
    description: 'Inspect GAL dialogue, patch existing narrative rows, add an initial choice set, and validate story reachability and assets.',
    instructions: () => import('./skills/story-branches/SKILL.md?raw').then(module => module.default),
    references: {
      'references/story-validation.md': () => import('./skills/story-branches/references/story-validation.md?raw').then(module => module.default)
    }
  }]);
}
