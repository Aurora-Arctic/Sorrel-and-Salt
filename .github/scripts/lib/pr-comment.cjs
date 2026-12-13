// The one layout every CI comment on a pull request uses, and the code that
// posts it. CommonJS because actions/github-script loads it with `require`.
//
// A sectioned comment (Vitest, Playwright) is written by several jobs at once,
// and GitHub's comment API has no conditional update, so each job writes only
// its own section, then re-reads the comment and writes again if a concurrent
// write dropped it (claude-docs/ci/pr-comments.md).
const fs = require('node:fs');
const crypto = require('node:crypto');

const STATUSES = {
  passed: { mark: '✅', word: 'Passed' },
  failed: { mark: '❌', word: 'Failed' },
  running: { mark: '⏳', word: 'Running' },
  skipped: { mark: '⏭️', word: 'Skipped' },
  warning: { mark: '⚠️', word: 'Warning' },
};

// A `final` section has no row in the table: its summary heads its own block,
// which comes after every other section's, whichever job writes first. Any
// section's write may also carry a `note` for the comment's heading and an
// `alert`, one line above its block that fails the heading whatever the
// section's own status, for a failure that belongs to no section.
const LAYOUTS = {
  vitest: {
    title: 'Vitest',
    column: 'Part',
    sections: [
      { key: 'dom', label: 'DOM (`dom`)' },
      { key: 'node', label: 'Node (`unit`, `rsc`)' },
      { key: 'db', label: 'Database (`db`, `db-mocking`, `workflow`)' },
      { key: 'coverage', label: 'Coverage and Slowest Files', final: true },
    ],
  },
  playwright: {
    title: 'Playwright',
    column: 'Suite',
    sections: [
      // `lastShardLabel`: the gate's last job runs the accessibility sweep, not a share of the specs.
      { key: 'gate', label: 'Gate Specs', lastShardLabel: 'Accessibility Sweep' },
      { key: 'stories', label: 'Stories' },
      { key: 'coverage', label: 'Coverage and Slowest Files', final: true },
    ],
  },
};

const LOG_LINES = 100;
// GitHub refuses a comment over 65,536 characters; a sectioned comment holds
// up to five sections, so each gets a smaller share.
const LIMITS = {
  single: { details: 40000, log: 20000 },
  section: { details: 12000, log: 6000 },
};
const VERIFY_DELAY_MS = 3000;
const VERIFY_JITTER_MS = 2000;
const MAX_ATTEMPTS = 5;

function heading(level, status, title, notes = []) {
  const { mark, word } = STATUSES[status];
  return [`${'#'.repeat(level)} ${mark} ${title}`, word, ...notes].join(' · ');
}

function footer({ sha, duration, notes = [], runUrl } = {}) {
  const parts = [];
  if (sha) parts.push(`Commit \`${sha.slice(0, 7)}\``);
  if (duration) parts.push(duration);
  parts.push(...notes);
  if (runUrl) parts.push(`[View Run](${runUrl})`);
  return parts.length ? `<sub>${parts.join(' · ')}</sub>` : '';
}

function logBlock(log) {
  const longestRun = Math.max(0, ...(log.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(3, longestRun + 1));
  return `<details><summary>Output</summary>\n\n${fence}text\n${log}\n${fence}\n\n</details>`;
}

function capped(text, max, what) {
  if (!text || text.length <= max) return text;
  return `*The ${what} is too long for a comment; the job summary has it in full.*`;
}

function tail(log, maxChars) {
  const lines = log.split('\n').slice(-LOG_LINES).join('\n');
  return lines.length <= maxChars ? lines : lines.slice(-maxChars);
}

function join(blocks) {
  return blocks.filter(Boolean).join('\n\n');
}

// The single-result layout: a lint, a typecheck, the branch rules, a deploy.
function renderComment({ marker, title, status, summary, details, log, footer: meta }) {
  return join([
    marker,
    heading(3, status, title),
    summary,
    capped(details, LIMITS.single.details, 'breakdown'),
    log ? logBlock(tail(log, LIMITS.single.log)) : '',
    footer(meta),
  ]);
}

const STATE_PATTERN = /<!-- ci-state (.*?) -->/s;

// JSON never holds `--` outside a string, so escaping it inside one keeps the
// state from closing its HTML comment early.
function encodeState(state) {
  return `<!-- ci-state ${JSON.stringify(state).replace(/--/g, '-\\u002d')} -->`;
}

function blockPattern(key) {
  return new RegExp(
    `<!-- ci-section:${key} -->\\n\\n([\\s\\S]*?)\\n\\n<!-- /ci-section:${key} -->`,
  );
}

function parseSectioned(body, layout) {
  const match = body.match(STATE_PATTERN);
  if (!match) return null;
  let state;
  try {
    state = JSON.parse(match[1]);
  } catch {
    return null;
  }
  const blocks = {};
  for (const { key } of layout.sections) {
    const block = body.match(blockPattern(key));
    if (block) blocks[key] = block[1];
  }
  return { state, blocks };
}

function overallStatus(statuses) {
  for (const status of ['failed', 'running', 'warning', 'passed']) {
    if (statuses.includes(status)) return status;
  }
  return 'skipped';
}

function cell(text) {
  return (text ?? '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|');
}

// A final section with no block still shows, since it has no row to say so.
function finalPlaceholder({ label }, { status, reported }) {
  if (reported) return heading(4, status, label);
  return status === 'skipped' ? `${label} was skipped.` : `${label} has not run yet.`;
}

function wrapBlock(key, block) {
  return `<!-- ci-section:${key} -->\n\n${block}\n\n<!-- /ci-section:${key} -->`;
}

// A suite's shards write sub-rows as they finish; until the end job writes the
// suite's own row, that row is derived from them.
function shardTotal(shards) {
  return Math.max(0, ...Object.values(shards).map(({ total }) => total));
}

function effectiveSection(state, key) {
  const section = state.sections[key];
  const shards = state.shards?.[key];
  if (section.reported || section.status !== 'running' || !shards) return section;
  const written = Object.values(shards);
  if (!written.length) return section;
  const failed = written.some(({ status }) => status === 'failed');
  return {
    ...section,
    status: failed ? 'failed' : 'running',
    summary: `${written.length} of ${shardTotal(shards)} shards finished`,
  };
}

function shardRows(shards, lastShardLabel) {
  if (!shards) return [];
  const total = shardTotal(shards);
  // The numbered rows count only the jobs that share the specs.
  const numbered = lastShardLabel ? total - 1 : total;
  return Array.from({ length: total }, (_, offset) => {
    const index = offset + 1;
    const { status, summary } = shards[index] ?? { status: 'running', summary: '' };
    const { mark, word } = STATUSES[status];
    const label =
      lastShardLabel && index === total ? lastShardLabel : `Shard ${index} of ${numbered}`;
    return `| ↳ ${label} | ${mark} ${word} | ${cell(summary)} |`;
  });
}

function renderSectioned({ marker, layout, title, state, blocks }) {
  const present = layout.sections.filter(({ key }) => state.sections[key]);
  const rows = present.filter(({ final }) => !final);
  const finals = present.filter(({ final }) => final);
  const table = [
    `| ${layout.column} | Status | Result |`,
    '| --- | --- | --- |',
    ...rows.flatMap(({ key, label, lastShardLabel }) => {
      const { status, summary } = effectiveSection(state, key);
      const { mark, word } = STATUSES[status];
      return [
        `| ${label} | ${mark} ${word} | ${cell(summary)} |`,
        ...shardRows(state.shards?.[key], lastShardLabel),
      ];
    }),
  ].join('\n');
  return join([
    `${marker}\n${encodeState(state)}`,
    heading(
      3,
      overallStatus(
        present.flatMap(({ key }) => {
          const { status, alert } = effectiveSection(state, key);
          return alert ? [status, 'failed'] : [status];
        }),
      ),
      title,
      present.map(({ key }) => state.sections[key].note).filter(Boolean),
    ),
    table,
    ...rows.filter(({ key }) => blocks[key]).map(({ key }) => wrapBlock(key, blocks[key])),
    ...finals.map((section) =>
      blocks[section.key]
        ? wrapBlock(section.key, blocks[section.key])
        : finalPlaceholder(section, state.sections[section.key]),
    ),
    footer({ sha: state.sha, runUrl: state.url }),
  ]);
}

function sectionBlock({ label, final }, { status, summary, details, log, alert }) {
  const content = [
    alert,
    final ? summary : '',
    capped(details, LIMITS.section.details, 'breakdown'),
    log ? logBlock(tail(log, LIMITS.section.log)) : '',
  ];
  if (!content.some(Boolean)) return '';
  return join([heading(4, status, label), ...content]);
}

// What one write does to a sectioned comment, from its current body (null when
// none exists). `write` is a reset ({ reset, skipped }) or one section's result
// ({ key, status, summary, details, log }). The action is `write`, `none` (post
// nothing) or `stale` (the comment belongs to a newer run).
function planSectionWrite(
  body,
  { layout, title = layout.title, marker, run, mergeQueue, write, token },
) {
  const parsed = body ? parseSectioned(body, layout) : null;
  const prior = parsed?.state ?? null;
  if (prior && prior.run > run.id) return { action: 'stale' };

  const keys = layout.sections.map(({ key }) => key);
  const fresh = (status) => ({ status, summary: '', token, attempt: run.attempt });
  const state = {
    v: 1,
    run: run.id,
    sha: run.sha,
    url: run.url,
    reset: null,
    sections: {},
    shards: {},
  };
  const blocks = {};
  const sameRun = prior?.run === run.id;

  if (write.reset) {
    if (mergeQueue) return { action: 'none' };
    const skipped = new Set(write.skipped);
    if (!body && keys.every((key) => skipped.has(key))) return { action: 'none' };
    state.reset = token;
    for (const key of keys) {
      const reported = sameRun ? prior.sections[key] : null;
      // Normally the reset lands first; one that arrives after a section of its
      // own attempt has reported must not put that section back to running.
      if (reported?.reported && reported.attempt >= run.attempt) {
        state.sections[key] = reported;
        if (parsed.blocks[key]) blocks[key] = parsed.blocks[key];
      } else {
        state.sections[key] = fresh(skipped.has(key) ? 'skipped' : 'running');
      }
      const kept = Object.entries(sameRun ? (prior.shards?.[key] ?? {}) : {}).filter(
        ([, child]) => child.attempt >= run.attempt,
      );
      if (kept.length) state.shards[key] = Object.fromEntries(kept);
    }
  } else {
    const section = layout.sections.find(({ key }) => key === write.key);
    if (!section) throw new Error(`The ${title} comment has no section "${write.key}".`);
    if (mergeQueue && !body && write.status !== 'failed' && !write.alert) {
      return { action: 'none' };
    }
    if (sameRun) {
      state.reset = prior.reset;
      Object.assign(state.sections, prior.sections);
      Object.assign(state.shards, prior.shards);
      Object.assign(blocks, parsed.blocks);
    } else if (!mergeQueue) {
      for (const key of keys) state.sections[key] = fresh('running');
    }
    if (write.shard) {
      const { index, total } = write.shard;
      state.sections[write.key] ??= fresh('running');
      state.shards[write.key] = {
        ...state.shards[write.key],
        [index]: {
          status: write.status,
          summary: write.summary ?? '',
          total,
          token,
          attempt: run.attempt,
        },
      };
      return { action: 'write', body: renderSectioned({ marker, layout, title, state, blocks }) };
    }
    state.sections[write.key] = {
      status: write.status,
      summary: write.summary ?? '',
      ...(write.note ? { note: write.note } : {}),
      ...(write.alert ? { alert: true } : {}),
      token,
      attempt: run.attempt,
      reported: true,
    };
    const block = sectionBlock(section, write);
    if (block) blocks[write.key] = block;
    else delete blocks[write.key];
  }

  return { action: 'write', body: renderSectioned({ marker, layout, title, state, blocks }) };
}

// Whether a write survived: `yes`, `no` (a concurrent write dropped it), or
// `stale` (a newer run has taken the comment over).
function sectionLanded(body, { layout, run, write, token }) {
  const state = body ? parseSectioned(body, layout)?.state : null;
  if (!state || state.run < run.id) return 'no';
  if (state.run > run.id) return 'stale';
  const held = write.shard
    ? state.shards?.[write.key]?.[write.shard.index]
    : state.sections[write.key];
  const landed = write.reset ? state.reset === token : held?.token === token;
  return landed ? 'yes' : 'no';
}

function inputsFromEnv(env) {
  return {
    checkName: env.CHECK_NAME ?? '',
    slug: env.MARKER_SLUG ?? '',
    prNumber: env.PR_NUMBER ?? '',
    mergeQueue: env.MERGE_QUEUE === 'true',
    outcome: env.OUTCOME ?? '',
    logFile: env.LOG_FILE ?? '',
    successMode: env.SUCCESS_MODE || 'minimize',
    summary: env.SUMMARY ?? '',
    details: env.DETAILS ?? '',
    headingNote: env.HEADING_NOTE ?? '',
    alert: env.ALERT ?? '',
    duration: env.DURATION ?? '',
    section: env.SECTION ?? '',
    shard: env.SHARD ?? '',
    reset: env.RESET === 'true',
    skippedSections: (env.SKIPPED_SECTIONS ?? '')
      .split(',')
      .map((key) => key.trim())
      .filter(Boolean),
  };
}

function runOf(context) {
  return {
    id: Number(context.runId),
    attempt: Number(context.runAttempt ?? process.env.GITHUB_RUN_ATTEMPT ?? 1),
    sha: context.payload?.pull_request?.head?.sha ?? context.sha,
    url: `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`,
  };
}

// Every comment carrying the marker, oldest first; the oldest is the one kept.
async function markedComments(github, { owner, repo, issue_number }, marker) {
  const all = await github.paginate(github.rest.issues.listComments, {
    owner,
    repo,
    issue_number,
    per_page: 100,
  });
  return all.filter((comment) => comment.body?.includes(marker)).sort((a, b) => a.id - b.id);
}

async function upsertComment(github, where, marker, body) {
  const [existing] = await markedComments(github, where, marker);
  if (existing) {
    await github.rest.issues.updateComment({ ...where, comment_id: existing.id, body });
  } else {
    await github.rest.issues.createComment({ ...where, body });
  }
}

function readLog(readFile, logFile) {
  try {
    return readFile(logFile);
  } catch {
    return `No output was captured at ${logFile || '(no log file named)'}.`;
  }
}

async function postSingle({ github, where, marker, title, inputs, run, readFile }) {
  const [existing] = await markedComments(github, where, marker);
  const passed = inputs.outcome === 'success';
  if (passed && inputs.mergeQueue) return 'none';

  if (passed && inputs.successMode === 'minimize') {
    if (!existing) return 'none';
    const body = renderComment({
      marker,
      title,
      status: 'passed',
      summary: inputs.summary ? `${inputs.summary} (previously failed)` : 'Previously failed.',
      footer: { sha: run.sha, duration: inputs.duration, runUrl: run.url },
    });
    await github.rest.issues.updateComment({ ...where, comment_id: existing.id, body });
    await github.graphql(
      `mutation($id: ID!) {
        minimizeComment(input: { subjectId: $id, classifier: RESOLVED }) {
          minimizedComment { isMinimized }
        }
      }`,
      { id: existing.node_id },
    );
    return 'resolved';
  }

  const body = renderComment({
    marker,
    title,
    status: passed ? 'passed' : 'failed',
    summary: inputs.summary,
    details: inputs.details,
    log: passed ? '' : readLog(readFile, inputs.logFile),
    footer: { sha: run.sha, duration: inputs.duration, runUrl: run.url },
  });
  if (existing) {
    // An earlier pass may have hidden it; the latest result must show.
    try {
      await github.graphql(
        `mutation($id: ID!) {
          unminimizeComment(input: { subjectId: $id }) {
            unminimizedComment { isMinimized }
          }
        }`,
        { id: existing.node_id },
      );
    } catch {
      // It was not hidden.
    }
  }
  await upsertComment(github, where, marker, body);
  return 'written';
}

function sectionStatus(outcome) {
  if (outcome === 'success') return 'passed';
  if (outcome === 'skipped') return 'skipped';
  return 'failed';
}

async function postSectioned(options) {
  const { github, core, where, marker, title, inputs, run, readFile, sleep, random } = options;
  const layout = LAYOUTS[inputs.slug];
  if (!layout) throw new Error(`No sectioned comment is named "${inputs.slug}".`);
  const status = sectionStatus(inputs.outcome);
  const shard = /^(\d+)\/(\d+)$/.exec(inputs.shard);
  if (inputs.shard && !shard)
    throw new Error(`The shard "${inputs.shard}" is not <index>/<total>.`);
  const write = inputs.reset
    ? { reset: true, skipped: inputs.skippedSections }
    : shard
      ? {
          key: inputs.section,
          status,
          summary: inputs.summary,
          shard: { index: Number(shard[1]), total: Number(shard[2]) },
        }
      : {
          key: inputs.section,
          status,
          summary: inputs.summary,
          details: inputs.details,
          note: inputs.headingNote,
          alert: inputs.alert,
          log: status === 'failed' || inputs.alert ? readLog(readFile, inputs.logFile) : '',
        };
  const token = crypto.randomUUID();
  const plan = (body) =>
    planSectionWrite(body, {
      layout,
      title,
      marker,
      run,
      mergeQueue: inputs.mergeQueue,
      write,
      token,
    });

  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    const [target] = await markedComments(github, where, marker);
    const { action, body } = plan(target?.body ?? null);
    if (action !== 'write') {
      core.info(`The ${title} comment needs no write (${action}).`);
      return action;
    }
    let created = null;
    if (target) {
      await github.rest.issues.updateComment({ ...where, comment_id: target.id, body });
    } else {
      created = (await github.rest.issues.createComment({ ...where, body })).data.id;
    }

    // Long enough for a write that read the comment before this one to land.
    await sleep(VERIFY_DELAY_MS + random() * VERIFY_JITTER_MS);
    const [kept] = await markedComments(github, where, marker);
    if (created !== null && kept && kept.id !== created) {
      await github.rest.issues.deleteComment({ ...where, comment_id: created });
      continue;
    }
    const landed = sectionLanded(kept?.body ?? null, { layout, run, write, token });
    if (landed === 'yes') return 'written';
    if (landed === 'stale') return 'stale';
    core.info(`A concurrent write dropped this section of the ${title} comment; writing it again.`);
  }
  core.warning(
    `The ${title} comment could not be confirmed after ${options.maxAttempts} attempts.`,
  );
  return 'unconfirmed';
}

async function postComment({
  github,
  context,
  core,
  inputs,
  readFile = (file) => fs.readFileSync(file, 'utf8'),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random = Math.random,
  maxAttempts = MAX_ATTEMPTS,
}) {
  const where = {
    owner: context.repo.owner,
    repo: context.repo.repo,
    issue_number: Number(inputs.prNumber),
  };
  const slug = inputs.mergeQueue ? `${inputs.slug}-mergequeue` : inputs.slug;
  const marker = `<!-- ci-${slug} -->`;
  const sectioned = Boolean(inputs.section) || inputs.reset;
  const baseTitle = sectioned
    ? (LAYOUTS[inputs.slug]?.title ?? inputs.checkName)
    : inputs.checkName;
  const title = inputs.mergeQueue ? `${baseTitle} (Merge Queue)` : baseTitle;
  const run = runOf(context);
  const options = {
    github,
    core,
    where,
    marker,
    title,
    inputs,
    run,
    readFile,
    sleep,
    random,
    maxAttempts,
  };
  return sectioned ? postSectioned(options) : postSingle(options);
}

module.exports = {
  renderComment,
  inputsFromEnv,
  runOf,
  upsertComment,
  postComment,
};
