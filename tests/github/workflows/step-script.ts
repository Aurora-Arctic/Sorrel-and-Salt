import { readFileSync } from 'node:fs';

import { parse } from 'yaml';

import { fromRoot } from '../../support/paths';
import type { Step } from './types';

/** The `run:` script of the step in `.github/workflows/<file>` whose `id`, or failing that `name`, is `step`. */
export function stepScript(file: string, step: string): string {
  const workflow = parse(readFileSync(fromRoot(`.github/workflows/${file}`), 'utf8')) as {
    jobs: Record<string, { steps?: Step[] }>;
  };
  const found = Object.values(workflow.jobs)
    .flatMap((job) => job.steps ?? [])
    .find((candidate) => candidate.id === step || candidate.name === step);
  if (!found?.run) throw new Error(`${file} has no step with id or name "${step}"`);
  return found.run;
}
