import { type MockInstance, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Issue, BoardItem, Field } from './types';

// Every `gh` call the script makes goes through execFileSync, so a stub here
// answers the reads from fixtures and records the writes: nothing reaches GitHub.
const calls: string[][] = [];
let answer: (args: string[]) => unknown = () => {
  throw new Error('no fixture');
};

vi.mock('node:child_process', () => ({
  execFileSync: (_command: string, args: string[]) => {
    calls.push(args);
    return JSON.stringify(answer(args));
  },
}));

vi.mock('node:timers/promises', () => ({ setTimeout: () => Promise.resolve() }));

const {
  BoardError,
  REPO,
  STATUSES,
  findMilestone,
  issueEditArgs,
  main,
  parseMoveArgs,
  planPlacement,
  reorderMutationArgs,
} = await import('../../scripts/task-board.mjs');

const issue = (number: number, id: string, milestone: string | null, state = 'OPEN'): Issue => ({
  number,
  title: `${id} — Testwort task`,
  milestone,
  state,
});

const milestone = (number: number, title: string, state = 'open') => ({
  number,
  title,
  state,
  openIssues: 1,
  closedIssues: 0,
  description: '',
});

describe('findMilestone', () => {
  const milestones = [
    milestone(1, 'Z. Bugfixes'),
    milestone(2, 'Z. Deferred'),
    milestone(3, 'Z. Outside the Website'),
    milestone(4, 'Wave 03 — Testwort'),
    milestone(5, 'Wave 03 — Testwort'),
    milestone(6, 'Retired — not done', 'closed'),
  ];

  it('returns the one open milestone with exactly that title', () => {
    expect(findMilestone('Z. Bugfixes', milestones).number).toBe(1);
    expect(findMilestone('Z. Outside the Website', milestones).number).toBe(3);
  });

  it('refuses a title no milestone has, including a prefix or a case variant', () => {
    expect(() => findMilestone('Z. Bug', milestones)).toThrow(BoardError);
    expect(() => findMilestone('z. bugfixes', milestones)).toThrow(/No open milestone/);
  });

  it('refuses a title several milestones share, naming them', () => {
    expect(() => findMilestone('Wave 03 — Testwort', milestones)).toThrow(/2 .*#4, #5/);
  });

  it('refuses a closed milestone unless closed ones are allowed', () => {
    expect(() => findMilestone('Retired — not done', milestones)).toThrow(/closed/);
    expect(findMilestone('Retired — not done', milestones, { open: false }).number).toBe(6);
  });
});

describe('issueEditArgs', () => {
  it('patches the issue through REST, sending a number as a typed field', () => {
    expect(issueEditArgs({ number: 7 }, { milestone: 3, state: 'closed' })).toEqual([
      'api',
      '-X',
      'PATCH',
      `repos/${REPO}/issues/7`,
      '-F',
      'milestone=3',
      '-f',
      'state=closed',
    ]);
  });
});

describe('parseMoveArgs', () => {
  it('reads --after and --last', () => {
    expect(parseMoveArgs(['MB.78', '--after', 'MB.12'])).toEqual({ id: 'MB.78', after: 'MB.12' });
    expect(parseMoveArgs(['MB.78', '--last'])).toEqual({ id: 'MB.78', last: true });
  });

  it.each([
    [[]],
    [['MB.78']],
    [['--last']],
    [['MB.78', '--after']],
    [['MB.78', '--after', '--last']],
    [['MB.78', '--last', '--after', 'MB.12']],
    [['MB.78', '--first']],
    [['MB.78', '--last', 'extra']],
  ])('refuses %j with the usage', (args) => {
    expect(() => parseMoveArgs(args)).toThrow(/usage:/);
  });
});

describe('planPlacement', () => {
  const issues = [
    issue(10, 'MB.1', 'Z. Bugfixes'),
    issue(11, 'M3.1', 'Wave 03 — Testwort'),
    issue(12, 'MB.2', 'Z. Bugfixes'),
    issue(13, 'MB.78', 'Z. Bugfixes'),
    issue(14, 'MB.3', 'Z. Bugfixes', 'CLOSED'),
    issue(15, 'M3.2', 'Wave 03 — Testwort'),
    issue(16, 'MB.9', null),
  ];
  // Board order: MB.1, MB.78, M3.1, MB.2, MB.3, M3.2.
  const listing = {
    projectId: 'P',
    items: [
      { id: 'i10', number: 10 },
      { id: 'i13', number: 13 },
      { id: 'i11', number: 11 },
      { id: 'i12', number: 12 },
      { id: 'i14', number: 14 },
      { id: 'i15', number: 15 },
      { id: 'i16', number: 16 },
      { id: 'draft', number: null },
    ],
  };
  const plan = (args: { id: string; after?: string; last?: boolean }) =>
    planPlacement({ issues, listing, ...args });

  it('--last moves the task after the last item on its own milestone, closed ones included', () => {
    expect(plan({ id: 'MB.78', last: true })).toEqual({
      projectId: 'P',
      move: { id: 'MB.78', itemId: 'i13', after: 'MB.3', afterId: 'i14' },
    });
  });

  it('--last plans nothing when the task already follows every item on its milestone', () => {
    expect(plan({ id: 'M3.2', last: true }).move).toBeNull();
  });

  it('--after moves the task directly after the named task', () => {
    expect(plan({ id: 'MB.78', after: 'MB.2' }).move).toEqual({
      id: 'MB.78',
      itemId: 'i13',
      after: 'MB.2',
      afterId: 'i12',
    });
  });

  it('--after plans nothing when the task already sits directly after it', () => {
    expect(plan({ id: 'MB.78', after: 'MB.1' }).move).toBeNull();
  });

  it('--after refuses a task on another milestone, the task itself, or one off the board', () => {
    expect(() => plan({ id: 'MB.78', after: 'M3.1' })).toThrow(/Wave 03/);
    expect(() => plan({ id: 'MB.78', after: 'MB.78' })).toThrow(BoardError);
    const offBoard = { projectId: 'P', items: listing.items.filter((item) => item.number !== 12) };
    expect(() => planPlacement({ issues, listing: offBoard, id: 'MB.78', after: 'MB.2' })).toThrow(
      /not on the Project/,
    );
  });

  it('refuses a task with no milestone, or alone on its milestone', () => {
    expect(() => plan({ id: 'MB.9', last: true })).toThrow(/no milestone/);
    const alone = [issue(20, 'MB.50', 'Z. Deferred'), ...issues];
    const withAlone = { projectId: 'P', items: [...listing.items, { id: 'i20', number: 20 }] };
    expect(() =>
      planPlacement({ issues: alone, listing: withAlone, id: 'MB.50', last: true }),
    ).toThrow(/only item/);
  });

  it('resolves both ids through the exact `<ID> — ` match', () => {
    expect(() => plan({ id: 'MB.7', last: true })).toThrow(/No tracked issue/);
    expect(() => plan({ id: 'MB.78', after: 'MB.99' })).toThrow(/No tracked issue/);
  });
});

// main(), with the reads answered from these fixtures.

// GitHub's issue status as REST spells it on an issue: `status` is this object, or null when none is set.
const ISSUE_STATUSES = ['Backlog', 'Todo', 'In progress', 'In review', 'Done', 'Not planned'];
const rawStatus = (name: string) => ({
  id: ISSUE_STATUSES.indexOf(name) + 1,
  name,
  category: name === 'Backlog' ? 'backlog' : 'planned',
});

const rawIssue = (
  number: number,
  id: string,
  milestoneTitle: string | null,
  state = 'open',
  reason: string | null = null,
) => ({
  number,
  title: `${id} — Testwort task`,
  state,
  state_reason: reason,
  html_url: `https://github.com/${REPO}/issues/${number}`,
  milestone: milestoneTitle ? { title: milestoneTitle } : null,
  labels: [{ name: 'tracked' }],
  status: null as ReturnType<typeof rawStatus> | null,
});

const rawMilestone = (number: number, title: string, state = 'open') => ({
  number,
  title,
  state,
  open_issues: 1,
  closed_issues: 0,
  description: '',
});

let rawIssues: ReturnType<typeof rawIssue>[];
let rawMilestones: ReturnType<typeof rawMilestone>[];

const isWrite = (args: string[]) =>
  args.includes('PATCH') || args.some((arg) => arg.includes('updateProjectV2ItemPosition'));
const writes = () => calls.filter(isWrite);
const rawOf = (number: number) => {
  const found = rawIssues.find((raw) => raw.number === number);
  if (!found) throw new Error(`no fixture issue #${number}`);
  return found;
};
const setIssueStatus = (number: number, name: string | null) => {
  rawOf(number).status = name === null ? null : rawStatus(name);
};
/** The REST write that sets an issue's status. */
const statusWrite = (number: number, status: string) => issueEditArgs({ number }, { status });

beforeEach(() => {
  calls.length = 0;
  rawIssues = [
    rawIssue(10, 'MB.1', 'Z. Bugfixes'),
    rawIssue(13, 'MB.78', 'Wave 03 — Testwort'),
    rawIssue(14, 'MB.3', 'Z. Bugfixes'),
    rawIssue(15, 'MB.4', 'Z. Bugfixes', 'closed', 'completed'),
  ];
  rawMilestones = [
    rawMilestone(1, 'Z. Bugfixes'),
    rawMilestone(2, 'Wave 03 — Testwort'),
    rawMilestone(3, 'Z. Deferred'),
    rawMilestone(4, 'Z. Deferred'),
    rawMilestone(9, 'Retired — not done', 'closed'),
  ];
  answer = (args) => {
    const endpoint = args.find((arg) => arg.startsWith('repos/')) ?? '';
    const single = /\/issues\/(\d+)$/.exec(endpoint);
    if (isWrite(args)) {
      // A REST `status` edit sets the issue's status, so a later read sees it, as GitHub's would.
      const status = args.find((arg) => arg.startsWith('status='))?.slice('status='.length);
      if (single && status) setIssueStatus(Number(single[1]), status);
      return {};
    }
    if (single) return rawOf(Number(single[1]));
    if (endpoint.includes('/issues?')) return [rawIssues];
    if (endpoint.includes('/milestones?')) return [rawMilestones];
    if (args.some((arg) => arg.includes('projectV2(number'))) {
      const items = [10, 14, 13, 15].map((number) => ({ id: `i${number}`, content: { number } }));
      return [{ data: { organization: { projectV2: { id: 'P', items: { nodes: items } } } } }];
    }
    throw new Error(`unexpected gh call: ${args.join(' ')}`);
  };
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('main: milestone', () => {
  it("sets the issue's milestone by the matched milestone's number", async () => {
    await main(['milestone', 'mb.78', 'Z. Bugfixes']);
    expect(writes()).toEqual([issueEditArgs({ number: 13 }, { milestone: 1 })]);
  });

  it('writes nothing when no milestone, or several, carry the title', async () => {
    await expect(main(['milestone', 'MB.78', 'Z. Bugfix'])).rejects.toThrow(/No open milestone/);
    await expect(main(['milestone', 'MB.78', 'Z. Deferred'])).rejects.toThrow(/#3, #4/);
    expect(writes()).toEqual([]);
  });

  it('writes nothing when the id matches no task, or the task is already there', async () => {
    await expect(main(['milestone', 'MB.7', 'Z. Bugfixes'])).rejects.toThrow(/No tracked issue/);
    await main(['milestone', 'MB.1', 'Z. Bugfixes']);
    expect(writes()).toEqual([]);
  });

  it('refuses missing arguments with the usage', async () => {
    await expect(main(['milestone', 'MB.78'])).rejects.toThrow(/usage:/);
  });
});

describe('main: retire', () => {
  it('closes the issue as not planned on the retired milestone in one write', async () => {
    await main(['retire', 'MB.78']);
    expect(writes()).toEqual([
      issueEditArgs({ number: 13 }, { milestone: 9, state: 'closed', state_reason: 'not_planned' }),
    ]);
  });

  it('refuses a task closed as completed, and writes nothing', async () => {
    await expect(main(['retire', 'MB.4'])).rejects.toThrow(/completed/);
    expect(writes()).toEqual([]);
  });

  it('writes nothing when the retired milestone is missing or doubled', async () => {
    rawMilestones = rawMilestones.filter((m) => m.number !== 9);
    await expect(main(['retire', 'MB.78'])).rejects.toThrow(/Retired — not done/);
    rawMilestones.push(
      rawMilestone(9, 'Retired — not done'),
      rawMilestone(10, 'Retired — not done'),
    );
    await expect(main(['retire', 'MB.78'])).rejects.toThrow(/#9, #10/);
    expect(writes()).toEqual([]);
  });

  it('writes nothing for a task already retired', async () => {
    rawIssues.push(rawIssue(16, 'MB.5', 'Retired — not done', 'closed', 'not_planned'));
    await main(['retire', 'MB.5']);
    expect(writes()).toEqual([]);
  });
});

describe('main: move', () => {
  it("makes reorder's position mutation once, after the milestone's last item", async () => {
    await main(['move', 'MB.1', '--last']);
    expect(writes()).toEqual([reorderMutationArgs('P', { itemId: 'i10', afterId: 'i15' })]);
  });

  it('writes nothing when the task is already in place', async () => {
    await main(['move', 'MB.3', '--after', 'MB.1']);
    expect(writes()).toEqual([]);
  });
});

describe('the status list', () => {
  it("is GitHub's issue statuses, in order, Backlog first", () => {
    expect(STATUSES).toEqual(['Backlog', 'In progress', 'In review', 'Done']);
  });
});

describe('main: list', () => {
  it("prints each issue's own status, and an open issue with none as Backlog", async () => {
    setIssueStatus(10, 'In progress');
    setIssueStatus(14, 'In review');
    expect(rawOf(13).status).toBeNull();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await main(['list']);
    const listed = JSON.parse(String(log.mock.calls[0][0])) as {
      number: number;
      status: unknown;
    }[];
    const open = listed.filter((entry) => [10, 13, 14].includes(entry.number));
    expect(Object.fromEntries(open.map((entry) => [entry.number, entry.status]))).toEqual({
      10: 'In progress',
      13: 'Backlog',
      14: 'In review',
    });
  });
});

const FIELDS = (project: number): Field[] => [
  {
    id: `F${project}-status`,
    name: 'Status',
    options: STATUS_NAMES.map((name) => ({ id: `O${project}-${name}`, name })),
  },
  { id: `F${project}-estimate`, name: 'Estimate' },
  {},
];
// The Project's Status options, renamed to match the issue statuses that sync into them.
const STATUS_NAMES = ['Backlog', 'In progress', 'In review', 'Done'];
const PROJECT_IDS: Record<number, string> = { 1: 'P1', 4: 'P4', 9: 'P9' };

/** A `gh api graphql` call as its operation and variables, `-F` ones typed. */
function graphqlCall(args: string[]) {
  const variables: Record<string, string | number> = {};
  let query = '';
  for (let i = 2; i < args.length; i += 2) {
    const [key, ...value] = args[i + 1].split('=');
    const text = value.join('=');
    if (key === 'query') query = text;
    else variables[key] = args[i] === '-F' ? Number(text) : text;
  }
  const operation =
    /(updateProjectV2ItemPosition|addProjectV2ItemById|deleteProjectV2Item)\(/.exec(query)?.[1] ??
    'query';
  return { operation, variables, query };
}

const isGraphql = (args: string[]) => args[0] === 'api' && args[1] === 'graphql';

describe('the Project writes', () => {
  let board: Map<number, BoardItem[]>;
  let fieldsOf: (project: number) => unknown[];
  let editsTakeEffect: boolean;
  let added: number;
  let log: MockInstance;

  const node = (item: BoardItem) => ({
    id: item.id,
    project: {
      id: PROJECT_IDS[item.project],
      number: item.project,
      fields: { nodes: fieldsOf(item.project) },
    },
    status: item.status === null ? null : { name: item.status },
    estimate: item.estimate === null ? null : { number: item.estimate },
  });
  const nodesOf = (number: number) => ({
    projectItems: { nodes: (board.get(number) ?? []).map(node) },
  });

  function answerGraphql(args: string[]) {
    const { operation, variables, query } = graphqlCall(args);
    if (operation === 'addProjectV2ItemById') {
      added += 1;
      const project = Number(String(variables.projectId).slice(1));
      const number = Number(String(variables.contentId).replace('I_', ''));
      const id = `new${added}`;
      board.get(number)?.push({ id, project, status: 'Backlog', estimate: null });
      return { data: { addProjectV2ItemById: { item: { id } } } };
    }
    if (operation === 'deleteProjectV2Item') {
      for (const [number, items] of board) {
        board.set(
          number,
          items.filter((item) => item.id !== variables.itemId),
        );
      }
      return {};
    }
    const projects = [...query.matchAll(/p(\d+): projectV2\(number: (\d+)\)/g)];
    if (projects.length) {
      const organization = Object.fromEntries(
        projects
          .filter(([, number]) => PROJECT_IDS[Number(number)])
          .map(([, number]) => [
            `p${number}`,
            {
              id: PROJECT_IDS[Number(number)],
              number: Number(number),
              fields: { nodes: fieldsOf(Number(number)) },
            },
          ]),
      );
      return { data: { organization } };
    }
    const aliases = [...query.matchAll(/i(\d+): issue\(number: \d+\)/g)];
    if (aliases.length) {
      const repository = Object.fromEntries(
        aliases.map(([, number]) => [`i${number}`, nodesOf(Number(number))]),
      );
      return { data: { repository } };
    }
    if (query.includes('issue(number: $number)')) {
      return { data: { repository: { issue: nodesOf(Number(variables.number)) } } };
    }
    throw new Error(`unexpected graphql call: ${query}`);
  }

  function answerEdit(args: string[]) {
    const value = (flag: string) => args[args.indexOf(flag) + 1];
    if (!editsTakeEffect) return {};
    const item = [...board.values()].flat().find((candidate) => candidate.id === value('--id'));
    if (!item) throw new Error(`no item ${value('--id')}`);
    if (args.includes('--number')) item.estimate = Number(value('--number'));
    else item.status = value('--single-select-option-id').replace(/^O\d+-/, '');
    return {};
  }

  const rest = (args: string[]) => args[0] === 'api' && ['POST', 'DELETE'].includes(args[2]);
  const projectWrites = () =>
    calls
      .filter(
        (args) =>
          args[0] === 'project' ||
          rest(args) ||
          (isGraphql(args) && graphqlCall(args).operation !== 'query'),
      )
      .map((args) => {
        if (!isGraphql(args)) return args;
        const { operation, variables } = graphqlCall(args);
        return { operation, variables };
      });
  const edit = (itemId: string, projectId: string, field: string, value: string[]) => [
    'project',
    'item-edit',
    '--id',
    itemId,
    '--project-id',
    projectId,
    '--field-id',
    field,
    ...value,
  ];
  const output = () => log.mock.calls.map((call) => String(call[0]));

  beforeEach(() => {
    board = new Map([[13, [{ id: 'i13', project: 1, status: 'Backlog', estimate: null }]]]);
    fieldsOf = FIELDS;
    editsTakeEffect = true;
    added = 0;
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
    rawIssues.push({ ...rawIssue(20, 'N1.1', 'N · Wave 01'), node_id: 'I_20' } as never);
    board.set(20, [{ id: 'i20', project: 1, status: 'In progress', estimate: 2 }]);
    setIssueStatus(20, 'In progress');
    const rest = answer;
    answer = (args) => {
      if (args[0] === 'project') return answerEdit(args);
      if (isGraphql(args) && !args.some((arg) => arg.includes('projectV2(number: $number)'))) {
        return answerGraphql(args);
      }
      if (args[0] === 'api' && ['POST', 'DELETE'].includes(args[2])) return {};
      return rest(args);
    };
  });

  describe('reading the item', () => {
    it('asks for the issue by number, typed, in the configured repository', async () => {
      await main(['find', 'MB.78']);
      const reads = calls.filter(isGraphql).map(graphqlCall);
      expect(reads).toHaveLength(1);
      expect(reads[0].variables).toEqual({
        owner: 'Aurora-Arctic',
        name: 'Sorrel-and-Salt',
        number: 13,
      });
      expect(reads[0].query).toMatch(/fieldValueByName\(name: "Status"\)/);
      expect(reads[0].query).toMatch(/fieldValueByName\(name: "Estimate"\)/);
    });

    it("reports the item's Project, ignoring a Project the board does not configure, and the issue's own status", async () => {
      board.get(13)?.unshift({ id: 'other', project: 9, status: 'Done', estimate: 1 });
      setIssueStatus(13, 'In review');
      // The Project item holds another status, so the printed one can only be the issue's.
      expect(board.get(13)?.find((item) => item.project === 1)?.status).toBe('Backlog');
      await main(['find', 'MB.78']);
      expect(JSON.parse(output()[0])).toMatchObject({
        number: 13,
        project: 1,
        status: 'In review',
      });
    });

    it('reports an issue with no status as Backlog, whatever its Project item holds', async () => {
      board.set(13, [{ id: 'i13', project: 1, status: 'In progress', estimate: null }]);
      expect(rawOf(13).status).toBeNull();
      await main(['find', 'MB.78']);
      expect(JSON.parse(output()[0])).toMatchObject({ number: 13, status: 'Backlog' });
    });

    it('refuses an issue on two configured Projects, pointing at place', async () => {
      board.get(13)?.push({ id: 'i13b', project: 4, status: null, estimate: null });
      await expect(main(['estimate', 'MB.78', '3'])).rejects.toThrow(/Projects 1 and 4.*place/);
      expect(projectWrites()).toEqual([]);
    });

    it('refuses an issue on no Project, naming the auto-add', async () => {
      board.set(13, []);
      await expect(main(['estimate', 'MB.78', '3'])).rejects.toThrow(/auto-add/);
      await expect(main(['estimate', 'N1.1', '3'])).resolves.toBeUndefined();
      board.set(20, []);
      await expect(main(['estimate', 'N1.1', '4'])).rejects.toThrow(/not on Project 4 yet.*place/);
    });
  });

  describe('status', () => {
    it("writes the issue's own status through REST, never the Project's Status field", async () => {
      setIssueStatus(13, 'Backlog');
      await main(['status', 'mb.78', 'In progress']);
      expect(writes()).toEqual([statusWrite(13, 'In progress')]);
      expect(projectWrites()).toEqual([]);
      expect(rawOf(13).status?.name).toBe('In progress');
    });

    it('judges the step by the issue status, not by what the Project item holds', async () => {
      setIssueStatus(13, 'In progress');
      board.set(13, [{ id: 'i13', project: 1, status: 'In review', estimate: null }]);
      // By the item this is a step back; by the issue it is the next step.
      await main(['status', 'MB.78', 'In review']);
      expect(writes()).toEqual([statusWrite(13, 'In review')]);
      expect(projectWrites()).toEqual([]);
    });

    it('reads an issue with no status as Backlog: Backlog writes nothing, a later status is written', async () => {
      board.set(13, [{ id: 'i13', project: 1, status: 'In review', estimate: null }]);
      expect(rawOf(13).status).toBeNull();
      await main(['status', 'MB.78', 'Backlog']);
      expect(writes()).toEqual([]);
      await main(['status', 'MB.78', 'In progress']);
      expect(writes()).toEqual([statusWrite(13, 'In progress')]);
      expect(projectWrites()).toEqual([]);
    });

    it("ranks GitHub's Todo with Backlog: Backlog writes nothing, a later status is written", async () => {
      setIssueStatus(13, 'Todo');
      await main(['status', 'MB.78', 'Backlog']);
      expect(writes()).toEqual([]);
      await main(['status', 'MB.78', 'In progress']);
      expect(writes()).toEqual([statusWrite(13, 'In progress')]);
    });

    it('writes nothing for the status the issue already has, whatever its Project item holds', async () => {
      setIssueStatus(13, 'In progress');
      expect(board.get(13)?.[0].status).toBe('Backlog');
      await main(['status', 'MB.78', 'In progress']);
      expect(writes()).toEqual([]);
      expect(projectWrites()).toEqual([]);
    });

    it('refuses a step back, Done and an unknown status, writing nothing', async () => {
      setIssueStatus(13, 'In review');
      // The item still holds Backlog, from which every one of these would be a step forward.
      expect(board.get(13)?.[0].status).toBe('Backlog');
      await expect(main(['status', 'MB.78', 'In progress'])).rejects.toThrow(/step back/);
      await expect(main(['status', 'MB.78', 'Backlog'])).rejects.toThrow(/step back/);
      await expect(main(['status', 'MB.78', 'Done'])).rejects.toThrow(/set by the merge/);
      await expect(main(['status', 'MB.78', 'Started'])).rejects.toThrow(/Unknown status/);
      expect(writes()).toEqual([]);
      expect(projectWrites()).toEqual([]);
    });

    it('refuses Not Started with a message naming Backlog, writing nothing', async () => {
      expect(rawOf(13).status).toBeNull();
      await expect(main(['status', 'MB.78', 'Not Started'])).rejects.toThrow(/Backlog/);
      expect(writes()).toEqual([]);
      expect(projectWrites()).toEqual([]);
    });
  });

  describe('estimate', () => {
    it("writes the hours as a number to the item's Estimate field", async () => {
      await main(['estimate', 'MB.78', '2.5']);
      expect(projectWrites()).toEqual([edit('i13', 'P1', 'F1-estimate', ['--number', '2.5'])]);
      expect(output()).toEqual(['MB.78: (unset) → 2.5h']);
    });

    it('writes nothing for the estimate the item already has', async () => {
      await main(['estimate', 'N1.1', '2']);
      expect(projectWrites()).toEqual([]);
      expect(output()).toEqual(['N1.1: 2 → 2h (already there)']);
    });

    it('refuses hours that are not a number of hours, and a Project with no Estimate field', async () => {
      await expect(main(['estimate', 'MB.78', '-1'])).rejects.toThrow(/number of hours/);
      await expect(main(['estimate', 'MB.78', 'three'])).rejects.toThrow(/number of hours/);
      fieldsOf = (project) => FIELDS(project).filter((field) => field.name !== 'Estimate');
      await expect(main(['estimate', 'MB.78', '3'])).rejects.toThrow(
        /Project 1 has no "Estimate" field/,
      );
      expect(projectWrites()).toEqual([]);
    });
  });

  describe('place --apply', () => {
    it('labels, adds, carries Status and Estimate, then removes the old item, in that order', async () => {
      await main(['place', 'N1.1', '--apply']);
      expect(projectWrites()).toEqual([
        ['api', '-X', 'POST', `repos/${REPO}/issues/20/labels`, '-f', 'labels[]=v1-next'],
        { operation: 'addProjectV2ItemById', variables: { projectId: 'P4', contentId: 'I_20' } },
        edit('new1', 'P4', 'F4-status', ['--single-select-option-id', 'O4-In progress']),
        edit('new1', 'P4', 'F4-estimate', ['--number', '2']),
        { operation: 'deleteProjectV2Item', variables: { projectId: 'P1', itemId: 'i20' } },
      ]);
      expect(board.get(20)).toEqual([
        { id: 'new1', project: 4, status: 'In progress', estimate: 2 },
      ]);
    });

    it('carries Done, which status refuses to set by hand', async () => {
      board.set(20, [{ id: 'i20', project: 1, status: 'Done', estimate: null }]);
      setIssueStatus(20, 'Done');
      await main(['place', 'N1.1', '--apply']);
      expect(projectWrites()).toContainEqual(
        edit('new1', 'P4', 'F4-status', ['--single-select-option-id', 'O4-Done']),
      );
      expect(board.get(20)).toEqual([{ id: 'new1', project: 4, status: 'Done', estimate: null }]);
    });

    it('writes only what differs on an item already on the target Project', async () => {
      board.set(20, [
        { id: 'i20', project: 1, status: 'In review', estimate: 3 },
        { id: 'j20', project: 4, status: 'In progress', estimate: 3 },
      ]);
      // The issue status agrees with the furthest item, so carrying either is the same write.
      setIssueStatus(20, 'In review');
      await main(['place', 'N1.1', '--apply']);
      expect(projectWrites()).toEqual([
        ['api', '-X', 'POST', `repos/${REPO}/issues/20/labels`, '-f', 'labels[]=v1-next'],
        edit('j20', 'P4', 'F4-status', ['--single-select-option-id', 'O4-In review']),
        { operation: 'deleteProjectV2Item', variables: { projectId: 'P1', itemId: 'i20' } },
      ]);
    });

    it('keeps the old item when the written values do not read back', async () => {
      editsTakeEffect = false;
      await expect(main(['place', 'N1.1', '--apply'])).rejects.toThrow(/Not verified.*N1\.1/);
      expect(
        projectWrites().filter(
          (write) => 'operation' in write && write.operation === 'deleteProjectV2Item',
        ),
      ).toEqual([]);
      expect(board.get(20)?.map((item) => item.project)).toEqual([1, 4]);
    });

    it('refuses a target Project whose Status lacks the carried option, before removing anything', async () => {
      fieldsOf = (project) =>
        FIELDS(project).map((field) =>
          field.options && project === 4
            ? { ...field, options: field.options.filter((o) => o.name !== 'In progress') }
            : field,
        );
      await expect(main(['place', 'N1.1', '--apply'])).rejects.toThrow(
        /Status has no "In progress"/,
      );
      expect(
        projectWrites().some(
          (write) => 'operation' in write && write.operation === 'deleteProjectV2Item',
        ),
      ).toBe(false);
    });

    it('reads the items fifty issues a query, each by number in the configured repository', async () => {
      for (let number = 100; number < 151; number++)
        rawIssues.push(rawIssue(number, `MB.${number}`, 'Z. Bugfixes'));
      await main(['place', '--all']);
      const reads = calls.filter(isGraphql).map(graphqlCall);
      expect(reads.map((read) => read.variables)).toEqual([
        { owner: 'Aurora-Arctic', name: 'Sorrel-and-Salt' },
        { owner: 'Aurora-Arctic', name: 'Sorrel-and-Salt' },
      ]);
      expect(reads.map((read) => read.query.match(/i\d+: issue/g)?.length)).toEqual([
        50,
        rawIssues.length - 50,
      ]);
      expect(projectWrites()).toEqual([]);
    });
  });

  describe('backfill-status', () => {
    // The Project items hold the old option names, or the renamed ones where the rename came first.
    beforeEach(() => {
      rawIssues.push(rawIssue(16, 'MB.5', 'Retired — not done', 'closed', 'not_planned'));
      setIssueStatus(20, null);
      setIssueStatus(14, 'In review');
      board.set(10, [{ id: 'i10', project: 1, status: 'In Progress', estimate: null }]);
      board.set(13, [{ id: 'i13', project: 1, status: 'Not Started', estimate: null }]);
      board.set(14, [{ id: 'i14', project: 1, status: 'In Progress', estimate: null }]);
      board.set(15, [{ id: 'i15', project: 1, status: 'Done', estimate: null }]);
      board.set(16, [{ id: 'i16', project: 1, status: 'In Progress', estimate: null }]);
      board.set(20, [{ id: 'i20', project: 1, status: 'In review', estimate: 2 }]);
    });

    const planned = [
      statusWrite(10, 'In progress'),
      statusWrite(13, 'Backlog'),
      statusWrite(20, 'In review'),
    ];
    const sorted = (list: string[][]) => [...list].sort((a, b) => a[3].localeCompare(b[3]));

    it("--apply gives each open task with no status its Project item's status, mapped to the new names", async () => {
      expect([10, 13, 20].map((number) => rawOf(number).status)).toEqual([null, null, null]);
      await main(['backfill-status', '--apply']);
      expect(sorted(writes())).toEqual(sorted(planned));
      expect(projectWrites()).toEqual([]);
    });

    it('leaves an open task whose status is set alone, even when its Project item differs', async () => {
      expect(board.get(14)?.[0].status).toBe('In Progress');
      await main(['backfill-status', '--apply']);
      expect(writes().length).toBeGreaterThan(0);
      expect(writes().filter((args) => args[3] === `repos/${REPO}/issues/14`)).toEqual([]);
      expect(rawOf(14).status?.name).toBe('In review');
    });

    it("raises an open task at Backlog to its Project item's status when the item is further along", async () => {
      setIssueStatus(10, 'Backlog');
      expect(board.get(10)?.[0].status).toBe('In Progress');
      await main(['backfill-status', '--apply']);
      expect(writes()).toContainEqual(statusWrite(10, 'In progress'));
      expect(rawOf(10).status?.name).toBe('In progress');
    });

    it('never writes a closed issue, whatever its Project item holds', async () => {
      expect([15, 16].map((number) => rawOf(number).status)).toEqual([null, null]);
      expect([15, 16].map((number) => board.get(number)?.[0].status)).toEqual([
        'Done',
        'In Progress',
      ]);
      await main(['backfill-status', '--apply']);
      expect(writes().length).toBeGreaterThan(0);
      const touched = writes().map((args) => args[3]);
      expect(touched).not.toContain(`repos/${REPO}/issues/15`);
      expect(touched).not.toContain(`repos/${REPO}/issues/16`);
    });

    it('is a dry run without --apply: it names each task it would write, and writes nothing', async () => {
      await main(['backfill-status']);
      expect(writes()).toEqual([]);
      expect(projectWrites()).toEqual([]);
      const text = output().join('\n');
      for (const id of ['MB.1', 'MB.78', 'N1.1']) expect(text).toContain(id);
      for (const id of ['MB.3', 'MB.4', 'MB.5']) expect(text).not.toContain(id);
    });

    // A closed-category status closes the issue, so an open task whose item says Done is skipped, not written.
    describe.each([['--apply'], ['(dry run)']])('a skipped task, %s', (mode) => {
      const run = () => main(['backfill-status', ...(mode === '--apply' ? ['--apply'] : [])]);
      const lineNaming = (id: string) =>
        output()
          .flatMap((text) => text.split('\n'))
          .find((line) => line.includes(id));

      it('skips an open task whose Project item is Done, naming it with the reason', async () => {
        rawIssues.push(rawIssue(17, 'MB.60', 'Z. Bugfixes'));
        board.set(17, [{ id: 'i17', project: 1, status: 'Done', estimate: null }]);
        expect(rawOf(17).status).toBeNull();
        await run();
        expect(writes().filter((args) => args[3] === `repos/${REPO}/issues/17`)).toEqual([]);
        expect(lineNaming('MB.1')).toBeDefined();
        expect(lineNaming('MB.60')).toMatch(/Done/);
      });

      it('skips an open task with no Project item, naming it with the reason', async () => {
        rawIssues.push(rawIssue(18, 'MB.70', 'Z. Bugfixes'));
        expect(board.has(18)).toBe(false);
        expect(rawOf(18).status).toBeNull();
        await run();
        expect(writes().filter((args) => args[3] === `repos/${REPO}/issues/18`)).toEqual([]);
        expect(lineNaming('MB.1')).toBeDefined();
        expect(lineNaming('MB.70')).toMatch(/Project/);
      });
    });

    it('plans zero writes on a second run, once the statuses are set', async () => {
      await main(['backfill-status', '--apply']);
      expect(writes()).toHaveLength(planned.length);
      calls.length = 0;
      await main(['backfill-status', '--apply']);
      expect(writes()).toEqual([]);
      expect(projectWrites()).toEqual([]);
    });
  });

  describe('the reorder mutation’s arguments', () => {
    it('sends the position mutation its ids as string variables', () => {
      expect(graphqlCall(reorderMutationArgs('P', { itemId: 'a', afterId: 'b' }))).toMatchObject({
        operation: 'updateProjectV2ItemPosition',
        variables: { projectId: 'P', itemId: 'a', afterId: 'b' },
      });
    });
  });
});

describe('main: link-pr', () => {
  let linked: number[];
  let mutation: string[] | undefined;
  beforeEach(() => {
    const base = answer;
    linked = [];
    mutation = undefined;
    answer = (args) => {
      const query = args.find((arg) => arg.startsWith('query=')) ?? '';
      if (query.includes('addCloseIssueReferences')) {
        mutation = args;
        linked = [21];
        return { data: {} };
      }
      if (query.includes('closedByPullRequestsReferences')) {
        return {
          data: {
            repository: {
              issue: {
                closedByPullRequestsReferences: { nodes: linked.map((number) => ({ number })) },
              },
            },
          },
        };
      }
      if (query.includes('pullRequest(number')) {
        return {
          data: { repository: { issue: { id: 'ISSUE_NODE' }, pullRequest: { id: 'PR_NODE' } } },
        };
      }
      return base(args);
    };
  });

  it('links the PR to the issue by their node ids, then confirms it shows', async () => {
    await main(['link-pr', 'mb.78', '21']);
    expect(mutation).toEqual(
      expect.arrayContaining(['issueId=ISSUE_NODE', 'pullRequestId=PR_NODE']),
    );
    expect(calls[calls.length - 1]?.join(' ')).toContain('closedByPullRequestsReferences');
  });

  it('writes nothing when the id matches no task', async () => {
    await expect(main(['link-pr', 'MB.7', '21'])).rejects.toThrow(/No tracked issue/);
    expect(mutation).toBeUndefined();
  });

  it('fails plainly when the PR is absent from the issue after the write', async () => {
    const linkThenDrop = answer;
    answer = (args) => {
      const result = linkThenDrop(args);
      linked = [];
      return result;
    };
    await expect(main(['link-pr', 'MB.78', '21'])).rejects.toThrow(/do not show/);
  });

  it('refuses missing or non-numeric arguments with the usage', async () => {
    await expect(main(['link-pr', 'MB.78'])).rejects.toThrow(/usage:/);
    await expect(main(['link-pr', 'MB.78', 'abc'])).rejects.toThrow(/usage:/);
  });
});
