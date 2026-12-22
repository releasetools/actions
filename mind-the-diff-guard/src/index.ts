import * as core from '@actions/core';
import { inputs, report } from '../../lib/src/action';
import { described } from '../../lib/src/event';
import { ABSENT } from '../../lib/src/settings';
import { skipRequested } from '../../lib/src/skip';
import { guardUpgrades } from './upgrades';

const SKIP_LABEL = 'skip-mind-the-diff-guard';

export function run(): void {
  try {
    if (skipRequested(SKIP_LABEL)) {
      core.notice(`Upgrade file check skipped: this pull request is labelled ${SKIP_LABEL}.`);
      return;
    }

    const options = inputs();
    if (options === null) {
      core.warning(ABSENT, { title: 'Upgrade file check skipped' });
      return;
    }

    const { recorded, failures } = guardUpgrades(options, described());
    report({
      passed: recorded,
      failures,
      title: 'Upgrade entry missing or malformed',
      nothing: 'No upgrade file changed, and no breaking change owes an entry',
      everything: 'Every changed upgrade file is sound',
      failed: 'Upgrade file check failed. See the annotations.',
    });
  } catch (err) {
    core.setFailed(err instanceof Error ? err.message : String(err));
  }
}

run();
