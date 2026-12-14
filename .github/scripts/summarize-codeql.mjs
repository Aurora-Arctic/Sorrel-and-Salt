// Code scanning's open alerts for a pull request's merge ref, kept to the lines
// the pull request changed, into the summary, details and outcome of the
// Security workflow's PR comment, and the full alert list into the file the
// comment's Output block tails. The analysis' SARIF file is not used: it holds
// every result in the repository and cannot tell a dismissed alert, which
// only GitHub knows.
import fs from 'node:fs';
import { formatFailures } from './lib/failure-list.mjs';
import { setOutput } from './lib/github-output.mjs';

const ALERTS_PATH = process.env.CODEQL_ALERTS || 'codeql-api-alerts.json';
const FILES_PATH = process.env.PR_FILES || 'pr-files.json';
const LIST_PATH = process.env.CODEQL_LIST || 'codeql-alerts.txt';

// `gh api --paginate --slurp` writes an array of pages.
const readPages = (path) => JSON.parse(fs.readFileSync(path, 'utf8')).flat();

if (!fs.existsSync(ALERTS_PATH) || !fs.existsSync(FILES_PATH)) {
  fs.writeFileSync(
    LIST_PATH,
    `No code scanning alerts were read from ${ALERTS_PATH}, or files from ${FILES_PATH}.\n`,
  );
  setOutput('summary', 'No results: the code scanning alerts could not be read.');
  setOutput('details', '');
  setOutput('outcome', 'failure');
  process.exit(0);
}

// The new-file line numbers each file's patch adds. A file with no patch
// (too large or binary) is `null`: GitHub gave no lines, so all count.
const addedLines = new Map();
for (const { filename, patch } of readPages(FILES_PATH)) {
  if (patch === undefined) {
    addedLines.set(filename, null);
    continue;
  }
  const added = new Set();
  let line = 0;
  for (const text of patch.split('\n')) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(text);
    if (hunk) line = Number(hunk[1]);
    else if (text.startsWith('+')) added.add(line++);
    else if (!text.startsWith('-') && !text.startsWith('\\')) line++;
  }
  addedLines.set(filename, added);
}

const onChangedLines = (path, start, end) => {
  if (!addedLines.has(path)) return false;
  const added = addedLines.get(path);
  if (added === null) return true;
  for (let line = start; line <= end; line++) if (added.has(line)) return true;
  return false;
};

const alerts = [];
for (const alert of readPages(ALERTS_PATH)) {
  if (alert.state !== 'open') continue;
  const location = alert.most_recent_instance?.location;
  const start = location?.start_line;
  if (!location?.path || !onChangedLines(location.path, start, location.end_line ?? start))
    continue;
  alerts.push({
    where: `${location.path}${start ? `:${start}` : ''}`,
    rule: `${alert.rule?.id ?? 'unknown rule'} (${alert.rule?.severity ?? 'warning'})`,
    message: (alert.most_recent_instance?.message?.text ?? '').split('\n')[0],
  });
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
