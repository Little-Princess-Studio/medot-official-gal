import { exists } from '@tauri-apps/plugin-fs';
import { registerVerificationRunner, type VerificationRunnerOutcome } from '@core/plugins/core/verificationRunners';
import type { VerificationAssertion } from '@core/agent/orchestration/verificationEvidence';
import { useDatabaseStore } from '@core/store/useDatabaseStore';
import { joinPaths, normalizePath } from '@core/utils/path';

type Rows = Record<string, Record<string, unknown>>;

export function registerGalVerificationRunners(): void {
  registerVerificationRunner({
    id: 'official-gal.unit.story-reachability',
    label: 'Official GAL Story Reachability & Asset Check',
    kind: 'unit',
    templateId: 'gal',
    pluginId: 'official-gal',
    description: 'Validates GAL scenes, speakers, choice ordering, dialogue reachability from entryId, and project-relative asset existence without mutating project state.',
    async run(request): Promise<VerificationRunnerOutcome> {
      const database = useDatabaseStore().database;
      const characters = (database.characters ?? {}) as Rows;
      const scenes = (database.scenes ?? {}) as Rows;
      const dialogue = (database.dialogue ?? {}) as Rows;
      const choices = (database.choices ?? {}) as Rows;

      const entryId = request.target
        ?? (typeof request.args?.entryId === 'string' ? request.args.entryId : undefined)
        ?? Object.keys(dialogue).sort()[0];

      const assertions: VerificationAssertion[] = [];
      const entryExists = Boolean(entryId && dialogue[entryId]);
      assertions.push({
        label: `entry dialogue '${entryId ?? ''}' exists`,
        passed: entryExists,
        actual: entryExists ? entryId : 'missing'
      });

      const refViolations: string[] = [];
      for (const [id, row] of Object.entries(dialogue)) {
        if (typeof row.scene !== 'string' || !scenes[row.scene]) refViolations.push(`dialogue.${id}.scene`);
        if (row.speaker && (typeof row.speaker !== 'string' || !characters[row.speaker])) refViolations.push(`dialogue.${id}.speaker`);
      }
      assertions.push({
        label: 'all dialogue scene & speaker references resolve',
        passed: refViolations.length === 0,
        expected: '0 violations',
        actual: refViolations.length ? refViolations.join(', ') : '0 violations'
      });

      const outgoing = new Map<string, string[]>();
      const choiceViolations: string[] = [];
      for (const [id, choice] of Object.entries(choices)) {
        if (typeof choice.source !== 'string' || !dialogue[choice.source]
          || typeof choice.target !== 'string' || !dialogue[choice.target]) {
          choiceViolations.push(`choices.${id}`);
          continue;
        }
        outgoing.set(choice.source, [...(outgoing.get(choice.source) ?? []), choice.target]);
      }
      assertions.push({
        label: 'all choice source/target references resolve',
        passed: choiceViolations.length === 0,
        expected: '0 violations',
        actual: choiceViolations.length ? choiceViolations.join(', ') : '0 violations'
      });

      for (const sceneId of Object.keys(scenes)) {
        const lines = Object.entries(dialogue)
          .filter(([, row]) => row.scene === sceneId)
          .sort((a, b) => Number(a[1].order) - Number(b[1].order) || a[0].localeCompare(b[0]));
        for (let i = 0; i + 1 < lines.length; i += 1) {
          const src = lines[i]?.[0];
          const dst = lines[i + 1]?.[0];
          if (src && dst && !outgoing.has(src)) outgoing.set(src, [dst]);
        }
      }

      const reachable = new Set<string>();
      const pending = entryExists && entryId ? [entryId] : [];
      while (pending.length) {
        const cur = pending.pop();
        if (!cur || reachable.has(cur) || !dialogue[cur]) continue;
        reachable.add(cur);
        pending.push(...(outgoing.get(cur) ?? []));
      }
      const unreachable = Object.keys(dialogue).filter((id) => !reachable.has(id));
      assertions.push({
        label: 'all dialogue lines reachable from entry',
        passed: unreachable.length === 0,
        expected: '0 unreachable',
        actual: unreachable.length ? unreachable.join(', ') : '0 unreachable'
      });

      const missingAssets: string[] = [];
      for (const [tableName, table, fields] of [
        ['characters', characters, ['portrait']],
        ['scenes', scenes, ['background', 'music']],
        ['dialogue', dialogue, ['voice']]
      ] as const) {
        for (const [id, row] of Object.entries(table)) {
          for (const field of fields) {
            const rel = row[field];
            if (typeof rel !== 'string' || !rel) continue;
            if (!await exists(normalizePath(joinPaths(request.projectPath, rel)))) {
              missingAssets.push(`${tableName}.${id}.${field}:${rel}`);
            }
          }
        }
      }
      assertions.push({
        label: 'all referenced narrative assets exist on disk',
        passed: missingAssets.length === 0,
        expected: '0 missing',
        actual: missingAssets.length ? missingAssets.join(', ') : '0 missing'
      });

      const passed = assertions.every((a) => a.passed);
      return {
        status: passed ? 'passed' : 'failed',
        summary: `GAL story unit check: ${assertions.filter((a) => a.passed).length}/${assertions.length} assertions passed.`,
        evidence: {
          channel: 'unit',
          targetRef: entryId ? `gal:story:${entryId}` : `gal:project:${request.projectPath}`,
          passed,
          assertions,
          limitations: ['Static narrative reachability and asset check; GAL template ships a Godot data adapter without a runtime scene.']
        },
        details: { entryId, reachableCount: reachable.size, unreachable }
      };
    }
  });
}
