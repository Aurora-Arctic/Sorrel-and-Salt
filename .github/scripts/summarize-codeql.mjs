// CodeQL's SARIF into the summary, details and outcome of the Security
// workflow's PR comment, and the full alert list into the file the comment's
// Output block tails. On a pull request CodeQL reports only the alerts on the
// changed lines, so every alert here is one the PR brought in or touched.
import fs from 'node:fs';
import { formatFailures } from './lib/failure-list.mjs';
import { setOutput } from './lib/github-output.mjs';

const SARIF_PATH = process.env.CODEQL_SARIF || '../results/javascript.sarif';
const LIST_PATH = process.env.CODEQL_LIST || 'codeql-alerts.txt';

if (!fs.existsSync(SARIF_PATH)) {
  fs.writeFileSync(LIST_PATH, `CodeQL wrote no SARIF file at ${SARIF_PATH}.\n`);
  setOutput('summary', 'No results: CodeQL wrote no SARIF file.');
  setOutput('details', '');
  setOutput('outcome', 'failure');
  process.exit(0);
}

const sarif = JSON.parse(fs.readFileSync(SARIF_PATH, 'utf8'));
const alerts = [];
for (const run of sarif.runs ?? []) {
  const ruleLevels = new Map(
    (run.tool?.driver?.rules ?? []).map((rule) => [rule.id, rule.defaultConfiguration?.level]),
  );
  for (const result of run.results ?? []) {
    // A suppressed alert was dismissed in the source and is not the PR's to fix.
    if (result.suppressions?.length) continue;
    const ruleId = result.ruleId ?? result.rule?.id ?? 'unknown rule';
    const location = result.locations?.[0]?.physicalLocation;
    const line = location?.region?.startLine;
    alerts.push({
      where: `${location?.artifactLocation?.uri ?? 'unknown file'}${line ? `:${line}` : ''}`,
      rule: `${ruleId} (${result.level ?? ruleLevels.get(ruleId) ?? 'warning'})`,
      message: (result.message?.text ?? '').split('\n')[0],
    });
  }
}

fs.writeFileSync(
  LIST_PATH,
  alerts.map(({ where, rule, message }) => `${where}  ${rule}  ${message}\n`).join(''),
);
setOutput(
  'summary',
  alerts.length === 0
    ? 'No alerts on the changed lines.'
    : `${alerts.length} ${alerts.length === 1 ? 'alert' : 'alerts'} on the changed lines.`,
);
setOutput(
  'details',
  formatFailures(
    alerts.map(({ where, rule, message }) => ({ file: where, title: rule, message })),
    { heading: 'Alerts on the changed lines' },
  ),
);
setOutput('outcome', alerts.length === 0 ? 'success' : 'failure');
