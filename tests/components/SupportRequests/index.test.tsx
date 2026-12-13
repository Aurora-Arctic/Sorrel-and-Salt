import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import SupportRequests from '@/components/SupportRequests';
import { supportHref, supportViewTabs } from '@/components/SupportRequests/href';
import TabbedPage from '@/components/TabbedPage';
import type {
  SupportRequestDetailEntry,
  SupportPerson,
  SupportRequestEntry,
  SupportViewer,
} from '@/components/SupportRequests/types';
import type {
  AssignSupportRequestMutation,
  AssignSupportRequestMutationVariables,
  LiftSupportTimeoutMutation,
  LiftSupportTimeoutMutationVariables,
  ReplyToSupportRequestMutation,
  ReplyToSupportRequestMutationVariables,
  SetSupportRequestIssueUrlMutation,
  SetSupportRequestIssueUrlMutationVariables,
  TimeOutSupportSenderMutation,
  TimeOutSupportSenderMutationVariables,
} from '@/gql/graphql';
import {
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
  mockGraphQLPendingMutation,
  mockGraphQLQuery,
} from '../../support/msw/graphql';
import { NOTE_NOT_ADDED } from '@/components/SupportRequests/reply-form';
import { ISSUE_LINK_NOT_SAVED } from '@/components/SupportRequests/issue-panel';
import {
  REQUEST_NOT_ASSIGNED,
  REQUEST_VISIBILITY_NOT_CHANGED,
} from '@/components/SupportRequests/detail';
import { choose, typeIn } from '../../support/interact';
import { renderWithQuery } from '../../support/render-with-query';
import { filterForm } from '../../support/filter-form';
import { emptyCellMark, rowCells } from '../../support/table';
import { router } from '../../support/next-navigation';
import { REPLY_NOT_SENT, REQUEST_NOT_RESOLVED } from '@/lib/graphql-failure';

// claude-docs/components/support-requests.md

vi.mock('next/navigation', async () => ({
  ...(await import('../../support/next-navigation')),
  usePathname: () => '/keepers/support',
}));

const ADMIN: SupportViewer = { id: 'admin-1', role: 'admin' };
const CURATOR: SupportViewer = { id: 'curator-1', role: 'curator' };
const ADMIN_ONLY = ['Assignee', 'GitHub Issue', 'For'];

// Asserted rather than declared, so the fixture compiles while the entry type still carries fields this page no longer reads.
const ROW = {
  id: 'r1',
  about: 'bug',
  subject: 'The moon icon is missing',
  status: 'open',
  sender: { id: 'u1', name: 'Ada Wortley', email: 'ada@example.test' },
  signedOut: false,
  anonymised: false,
  assignee: null,
  curatorVisible: false,
  errorCode: 500,
  errorReference: null,
  createdAt: new Date('2026-10-29T09:00:00Z'),
  lastFromSenderAt: new Date('2026-10-30T14:05:00Z'),
  senderReplied: false,
  betaTester: false,
  resolvedBySender: false,
} as SupportRequestEntry;

const DETAIL: SupportRequestDetailEntry = {
  ...ROW,
  message: 'There is no moon on the spell page.',
  path: '/coven/[slug]/grimoire',
  errorDetail: null,
  issueUrl: null,
  resolvedBy: null,
  resolvedAt: null,
  replies: [],
  timeouts: [],
};

// Under a query client, as the app's providers put it: the assignee picker asks /api/graphql as a keeper types.
const open = (viewer: SupportViewer, detail: Partial<SupportRequestDetailEntry> = {}) =>
  renderWithQuery(
    <StatusRegionProvider>
      <SupportRequests requests={[ROW]} viewer={viewer} opened={{ ...DETAIL, ...detail }} />
    </StatusRegionProvider>,
  );

const dialog = () => screen.getByRole('dialog', { name: new RegExp(ROW.subject) });
const chooseReply = () => fireEvent.click(within(dialog()).getByRole('radio', { name: 'Reply' }));

const openTimeOut = () =>
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Time-Out', expanded: false }));

const timeOutSubmit = () => within(dialog()).getByRole('button', { name: 'Time Out Sender' });

const confirmTimeOut = () => fireEvent.click(screen.getByRole('button', { name: 'Time Out' }));
const resolveQuestion = () => screen.findByRole('group', { name: /sender sees it as resolved/ });

// The assignee is a search box: what is typed is asked of /api/graphql, and a match is chosen from its list.
const assigneeBox = () => within(dialog()).getByRole('combobox', { name: 'Assignee' });
// The dialog's own outcome region is the status with no name; a combobox's result count is named after its box.
const dialogStatus = () => {
  const own = within(dialog())
    .getAllByRole('status')
    .filter((region) => !region.hasAttribute('aria-label'));
  expect(own).toHaveLength(1);
  return own[0]!;
};
const assigneeList = () => screen.getByRole('listbox', { name: 'Assignee choices' });
const assigneeOption = (name: string) =>
  within(assigneeList()).findByRole('option', { name: new RegExp(`^${name}`) });

const CURTIS: SupportPerson = { id: 'curator-1', name: 'Curtis' };

// The server's keepers and curators, sorted by name. It answers a page of `PAGE` matches for the text typed, as the
// cursor helper would, so a person past them is reached only by typing their name.
const STAFF: SupportPerson[] = [
  { id: 'keeper-1', name: 'Agnes Testwort' },
  { id: 'keeper-3', name: 'Bryony Testwort' },
  CURTIS,
  { id: 'curator-9', name: 'Zinnia Farwort' },
];
const PAGE = 2;

/** Answers the picker's search from `staff`, and returns the variables of every search asked. */
function offerAssignees(staff: readonly SupportPerson[] = STAFF): Record<string, unknown>[] {
  const asked: Record<string, unknown>[] = [];
  mockGraphQLQuery('SupportAssignees', (variables: Record<string, unknown>) => {
    asked.push(variables);
    const typed = String(variables.query ?? '')
      .trim()
      .toLowerCase();
    const matches = staff.filter((person) => person.name.toLowerCase().includes(typed));
    return {
      supportAssignees: {
        edges: matches
          .slice(0, PAGE)
          .map((node) => ({ cursor: node.id, node: { __typename: 'User', ...node } })),
        pageInfo: { hasNextPage: matches.length > PAGE, endCursor: matches[PAGE - 1]?.id ?? null },
      },
    };
  });
  return asked;
}

/** Types into the picker as a keeper does, focusing it first, and picks the match the server answers. */
async function chooseAssignee(name: string, typed: string = name): Promise<void> {
  const box = assigneeBox();
  act(() => box.focus());
  fireEvent.click(box);
  typeIn(box, typed);
  fireEvent.click(await assigneeOption(name));
}

const BASE = { id: 'u0', name: 'Bea Hollis', email: 'bea@example.test' };

beforeEach(() => {
  router.refresh.mockClear();
});

describe('SupportRequests list', () => {
  it('shows about, subject, status, sender, assignee, curator visibility and error number per row', () => {
    render(<SupportRequests requests={[ROW]} viewer={ADMIN} />);
    const row = screen.getByRole('row', { name: /moon icon/ });
    for (const text of ['Bug', 'Ada Wortley', 'Unassigned', 'Not Shared', '500']) {
      expect(within(row).getByText(text)).toBeInTheDocument();
    }
    expect(within(row).getByRole('button', { name: 'Open' })).toBeInTheDocument();
    expect(within(row).queryByText('Open')).toBeNull();
    expect(
      within(row).getByRole('link', { name: `${ROW.subject} from Ada Wortley` }),
    ).toHaveAttribute('href', '/keepers/support?request=r1');
  });

  it('says what the filter left out when no request matches', () => {
    render(
      <SupportRequests
        requests={[]}
        viewer={ADMIN}
        filter={{ about: 'bug', view: 'needs_staff', errorCode: '', sender: '' }}
      />,
    );
    expect(screen.getByText(/No support requests match/)).toBeInTheDocument();
  });
});

describe('Error reference', () => {
  it('is shown beside the error number with an icon button that copies it', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    open(ADMIN, { errorReference: 'abc123' });
    expect(within(dialog()).getByText('abc123')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Copy Error Reference' }));
    expect(writeText).toHaveBeenCalledWith('abc123');
  });

  it('is left out when the request has none', () => {
    open(ADMIN);
    expect(within(dialog()).queryByRole('button', { name: 'Copy Error Reference' })).toBeNull();
  });
});

describe('Error detail', () => {
  it.each([
    ['a keeper', ADMIN],
    ['a curator', CURATOR],
  ])('is shown to %s with the error', (_name, viewer) => {
    open(viewer, { errorReference: 'abc123', errorDetail: 'TypeError: Testwort' });
    expect(within(dialog()).getByText('TypeError: Testwort')).toBeInTheDocument();
  });

  it('is left out when the request has none', () => {
    open(ADMIN, { errorReference: 'abc123' });
    expect(
      within(dialog())
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).not.toContain('Error Details');
  });
});

describe('Reply', () => {
  it('tells the keeper the sender is emailed that a reply is waiting', () => {
    open(ADMIN);
    chooseReply();
    expect(
      within(dialog()).getByRole('textbox', { name: /^Your Reply/ }),
    ).toHaveAccessibleDescription(/sender is emailed that a reply is waiting/);
  });

  it('counts the reply against 4000 characters without cutting what is typed', () => {
    open(ADMIN);
    chooseReply();
    const body = within(dialog()).getByRole('textbox', { name: /^Your Reply/ });

    fireEvent.change(body, { target: { value: 'x'.repeat(4002) } });

    expect(body).toHaveValue('x'.repeat(4002));
    expect(body).toHaveAccessibleDescription(/2 characters over/);
  });

  it('is disabled until there is a body, then sends it and reads the page again', async () => {
    const sent: ReplyToSupportRequestMutationVariables[] = [];
    mockGraphQLMutation<ReplyToSupportRequestMutation, ReplyToSupportRequestMutationVariables>(
      'ReplyToSupportRequest',
      (variables) => {
        sent.push(variables);
        return { replyToSupportRequest: { __typename: 'SupportReply', id: 'x' } };
      },
    );
    open(ADMIN);
    chooseReply();
    const reply = within(dialog()).getByRole('button', { name: 'Reply' });
    expect(reply).toBeDisabled();

    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Your Reply/ }), {
      target: { value: 'Thank you, we are looking.' },
    });
    expect(reply).toBeEnabled();
    fireEvent.click(reply);

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sent).toEqual([
      { requestId: 'r1', body: 'Thank you, we are looking.', waitingOnSender: false },
    ]);
  });

  it('says the reply was not sent when the reply got no answer', async () => {
    mockGraphQLNoAnswer('ReplyToSupportRequest');
    open(ADMIN);
    chooseReply();
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Your Reply/ }), {
      target: { value: 'Thank you, we are looking.' },
    });

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Reply' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(REPLY_NOT_SENT);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('marks the reply waiting on the sender when that choice is on', async () => {
    const sent: ReplyToSupportRequestMutationVariables[] = [];
    mockGraphQLMutation<ReplyToSupportRequestMutation, ReplyToSupportRequestMutationVariables>(
      'ReplyToSupportRequest',
      (variables) => {
        sent.push(variables);
        return { replyToSupportRequest: { __typename: 'SupportReply', id: 'x' } };
      },
    );
    open(ADMIN);
    chooseReply();
    fireEvent.click(within(dialog()).getByRole('switch', { name: /Waiting on Sender/ }));
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Your Reply/ }), {
      target: { value: 'Which jar?' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.waitingOnSender).toBe(true);
  });

  it('holds the Waiting on Sender choice still while the reply sends, without showing it as loading', async () => {
    const answer = mockGraphQLPendingMutation<ReplyToSupportRequestMutation>(
      'ReplyToSupportRequest',
      { replyToSupportRequest: { id: 'x' } },
    );
    // Answered however the test ends, so a failed assertion leaves no request open to stall the next test.
    onTestFinished(answer);
    open(ADMIN);
    chooseReply();
    const waiting = within(dialog()).getByRole('switch', { name: /Waiting on Sender/ });
    // Precondition: the choice can be changed before the reply goes.
    expect(waiting).toBeEnabled();
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Your Reply/ }), {
      target: { value: 'Which jar?' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Reply' }));

    // The reply is in flight once its own button reports busy.
    await waitFor(() =>
      expect(within(dialog()).getByRole('button', { name: /Replying/ })).toHaveAttribute(
        'aria-busy',
        'true',
      ),
    );
    expect(waiting).toBeDisabled();
    expect(waiting).not.toHaveAttribute('aria-busy');

    answer();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });
});

describe('A timed-out sender', () => {
  const standing = (until: Date, liftedAt: Date | null = null) => ({
    id: 't1',
    until,
    note: 'Repeated sends',
    liftedAt,
    createdAt: new Date('2026-10-01T00:00:00Z'),
    setBy: { id: 'admin-1', name: 'Ash Warden' },
    liftedBy: null,
  });
  const NOTICE = /The sender cannot answer until/;

  const replySent = () => {
    const sent: ReplyToSupportRequestMutationVariables[] = [];
    mockGraphQLMutation<ReplyToSupportRequestMutation, ReplyToSupportRequestMutationVariables>(
      'ReplyToSupportRequest',
      (variables) => {
        sent.push(variables);
        return { replyToSupportRequest: { __typename: 'SupportReply', id: 'x' } };
      },
    );
    return sent;
  };
  const writeReply = () => {
    open(ADMIN, { timeouts: [standing(new Date('2999-01-01T00:00:00Z'))] });
    chooseReply();
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Your Reply/ }), {
      target: { value: 'Noted.' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Reply' }));
  };

  it('is told to staff replying, with the end time', () => {
    open(ADMIN, { timeouts: [standing(new Date('2999-01-01T00:00:00Z'))] });
    chooseReply();
    expect(within(dialog()).getByText(NOTICE)).toHaveTextContent(/1 January 2999/);
  });

  it('is told to staff replying when the time-out has no end date', () => {
    open(ADMIN, { timeouts: [{ ...standing(new Date()), until: null }] });
    chooseReply();
    expect(
      within(dialog()).getByText('The sender cannot answer while timed out with no end date.'),
    ).toBeInTheDocument();
  });

  it('asks staff before a reply goes, and sends it on Send Reply', async () => {
    const sent = replySent();
    writeReply();
    const question = await screen.findByRole('group', { name: /timed out/ });
    expect(sent).toHaveLength(0);

    fireEvent.click(within(question).getByRole('button', { name: 'Send Reply' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toBe('Noted.');
  });

  it('sends nothing when staff answer Cancel, and keeps the reply written', async () => {
    const sent = replySent();
    writeReply();
    const question = await screen.findByRole('group', { name: /timed out/ });
    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('group', { name: /timed out/ })).toBeNull();
    expect(within(dialog()).getByRole('textbox', { name: /^Your Reply/ })).toHaveValue('Noted.');
    expect(sent).toHaveLength(0);
  });

  it('is not told to staff when no time-out stands: none, lifted or past', () => {
    open(ADMIN);
    chooseReply();
    expect(within(dialog()).queryByText(/cannot answer/)).toBeNull();
    cleanup();
    open(ADMIN, {
      timeouts: [
        standing(new Date('2999-01-01T00:00:00Z'), new Date('2026-10-02T00:00:00Z')),
        { ...standing(new Date('2001-01-01T00:00:00Z')), id: 't0' },
      ],
    });
    chooseReply();
    expect(within(dialog()).queryByText(/cannot answer/)).toBeNull();
  });

  it('is not told to staff writing an internal note', () => {
    open(ADMIN, { timeouts: [standing(new Date('2999-01-01T00:00:00Z'))] });
    expect(within(dialog()).queryByText(NOTICE)).toBeNull();
  });
});

describe('Time-Out', () => {
  const writeNote = (note = 'Repeated sends') =>
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Note/ }), {
      target: { value: note },
    });
  const MESSAGE = 'Please keep each request to one problem.';
  const writeMessage = (message = MESSAGE) =>
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Message to User/ }), {
      target: { value: message },
    });
  const timeOutSent = () => {
    const sent: TimeOutSupportSenderMutationVariables[] = [];
    mockGraphQLMutation<TimeOutSupportSenderMutation, TimeOutSupportSenderMutationVariables>(
      'TimeOutSupportSender',
      (variables) => {
        sent.push(variables);
        return { timeOutSupportSender: { __typename: 'SupportTimeout', id: 't' } };
      },
    );
    return sent;
  };

  it('marks the note required, and is off until one is written', () => {
    open(ADMIN);
    openTimeOut();
    writeMessage();
    const note = within(dialog()).getByRole('textbox', { name: /^Note/ });
    expect(note).toHaveAttribute('aria-required', 'true');
    expect(timeOutSubmit()).toBeDisabled();

    writeNote('   ');
    expect(timeOutSubmit()).toBeDisabled();
    writeNote();
    expect(timeOutSubmit()).toBeEnabled();
  });

  it('is off while Until a Date has no date, and on for a span', () => {
    open(ADMIN);
    openTimeOut();
    writeNote();
    writeMessage();
    expect(timeOutSubmit()).toBeEnabled();

    choose('For', 'Until a Date');
    expect(timeOutSubmit()).toBeDisabled();
  });

  it('sends no end for No End Date, with the note, after asking', async () => {
    const sent = timeOutSent();
    open(ADMIN);
    openTimeOut();
    choose('For', 'No End Date');
    writeNote();
    writeMessage();
    fireEvent.click(timeOutSubmit());
    expect(sent).toHaveLength(0);
    confirmTimeOut();

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sent).toEqual([{ userId: 'u1', until: null, note: 'Repeated sends', message: MESSAGE }]);
  });

  it('marks the message required, and sends nothing until one is written', () => {
    const sent = timeOutSent();
    open(ADMIN);
    openTimeOut();
    writeNote();

    expect(timeOutSubmit()).toBeDisabled();
    writeMessage('   ');
    expect(timeOutSubmit()).toBeDisabled();
    fireEvent.click(timeOutSubmit());
    expect(screen.queryByRole('button', { name: 'Time Out' })).toBeNull();
    expect(sent).toHaveLength(0);

    // Why it could have been sent: with a message written, the same form is ready.
    writeMessage();
    expect(timeOutSubmit()).toBeEnabled();
  });

  it('offers a Message to User, said to be emailed to them, beside a note said to be seen by staff only', () => {
    open(ADMIN);
    openTimeOut();

    const message = within(dialog()).getByRole('textbox', { name: /^Message to User/ });
    expect(message).toHaveAttribute('aria-required', 'true');
    expect(message).toHaveAccessibleDescription(/email/i);
    expect(within(dialog()).getByRole('textbox', { name: /^Note/ })).toHaveAccessibleDescription(
      /Seen by staff only/,
    );
  });

  it('sends the message to the user, trimmed, with the time-out, after asking', async () => {
    const sent = timeOutSent();
    open(ADMIN);
    openTimeOut();
    writeNote();
    writeMessage(`  ${MESSAGE}  `);
    fireEvent.click(timeOutSubmit());
    // Precondition: nothing goes before the confirmation.
    expect(sent).toHaveLength(0);
    confirmTimeOut();

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      userId: 'u1',
      note: 'Repeated sends',
      message: 'Please keep each request to one problem.',
    });
  });

  it('sends the sender and an end a day on, after asking', async () => {
    const sent = timeOutSent();
    open(ADMIN);
    openTimeOut();
    writeNote();
    writeMessage();
    fireEvent.click(timeOutSubmit());
    expect(sent).toHaveLength(0);
    confirmTimeOut();

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sent[0]?.userId).toBe('u1');
    const ahead = new Date(sent[0]?.until as string).getTime() - Date.now();
    expect(ahead).toBeGreaterThan(23 * 60 * 60 * 1000);
    expect(ahead).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
    expect(sent[0]?.note).toBe('Repeated sends');
  });

  it('shows a standing time-out with no end date as having none, with Lift in place of the form', () => {
    open(ADMIN, {
      timeouts: [
        {
          id: 't3',
          until: null,
          note: 'Spam',
          liftedAt: null,
          createdAt: new Date('2026-10-01T00:00:00Z'),
          setBy: { id: 'admin-1', name: 'Ash Warden' },
          liftedBy: null,
        },
      ],
    });
    openTimeOut();
    const panel = within(dialog());
    expect(panel.getAllByText(/with no end date/).length).toBeGreaterThan(0);
    expect(panel.getByRole('button', { name: 'Lift' })).toBeInTheDocument();
    expect(panel.queryByLabelText('For')).toBeNull();
  });

  it('shows the standing time-out with Lift in place of the form, and a history link to the earlier ones', () => {
    open(ADMIN, {
      timeouts: [
        {
          id: 't2',
          until: new Date('2999-01-01T00:00:00Z'),
          note: 'Repeated sends',
          liftedAt: null,
          createdAt: new Date('2026-10-01T00:00:00Z'),
          setBy: { id: 'admin-1', name: 'Ash Warden' },
          liftedBy: null,
        },
        {
          id: 't1',
          until: new Date('2001-01-10T00:00:00Z'),
          note: 'First warning',
          liftedAt: null,
          createdAt: new Date('2001-01-03T00:00:00Z'),
          setBy: null,
          liftedBy: null,
        },
      ],
    });
    openTimeOut();
    const panel = within(dialog());
    expect(panel.getByText(/Repeated sends/)).toBeInTheDocument();
    expect(panel.getByText(/Set by Ash Warden/)).toBeInTheDocument();
    expect(panel.getByRole('link', { name: 'Earlier Time-Outs' })).toHaveAttribute(
      'href',
      expect.stringContaining('user=u1'),
    );
    expect(panel.queryByText(/First warning/)).toBeNull();
    expect(panel.getAllByRole('button', { name: 'Lift' })).toHaveLength(1);
    expect(panel.queryByLabelText('For')).toBeNull();
  });

  it('shows a signed-out sender’s standing address time-out with Lift in place of the form, and lifts it by its id after asking', async () => {
    const lifted: LiftSupportTimeoutMutationVariables[] = [];
    mockGraphQLMutation<LiftSupportTimeoutMutation, LiftSupportTimeoutMutationVariables>(
      'LiftSupportTimeout',
      (variables) => {
        lifted.push(variables);
        return { liftSupportTimeout: { id: 't-address' } };
      },
    );
    open(ADMIN, {
      sender: { id: 's0', name: 'Support, signed out', email: 'visitor@example.test' },
      signedOut: true,
      timeouts: [
        {
          id: 't-address',
          until: null,
          note: 'Repeated sends',
          liftedAt: null,
          createdAt: new Date('2026-10-01T00:00:00Z'),
          setBy: { id: 'admin-1', name: 'Ash Warden' },
          liftedBy: null,
        },
      ],
    });
    openTimeOut();
    const panel = within(dialog());
    expect(panel.queryByLabelText('For')).toBeNull();

    fireEvent.click(panel.getByRole('button', { name: 'Lift' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lift Time-Out' }));

    await waitFor(() => expect(lifted).toEqual([{ id: 't-address' }]));
  });
});

describe('Issue', () => {
  it('turns a project-board link into the plain issue address when the field is left', () => {
    open(ADMIN);
    const field = within(dialog()).getByRole('textbox', { name: 'GitHub Issue' });

    fireEvent.change(field, {
      target: {
        value:
          'https://github.com/orgs/Aurora-Arctic/projects/1/views/1?pane=issue&issue=Aurora-Arctic%7CSorrel-and-Salt%7C1409',
      },
    });
    fireEvent.blur(field);

    expect(field).toHaveValue('https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/1409');
  });

  it('says a pasted address that is not an issue on the project beside its field', async () => {
    mockGraphQLError('SetSupportRequestIssueUrl', {
      code: 'VALIDATION',
      fieldErrors: [
        {
          path: ['issueUrl'],
          message:
            'Paste a GitHub issue link, like github.com/Aurora-Arctic/Sorrel-and-Salt/issues/1409, or a link opened from the project board.',
        },
      ],
    });
    open(ADMIN);
    const field = within(dialog()).getByRole('textbox', { name: 'GitHub Issue' });
    const saveIssue = within(dialog()).getByRole('button', { name: 'Save Issue' });
    expect(saveIssue).toBeDisabled();

    fireEvent.change(field, { target: { value: 'https://example.test/issues/4' } });
    fireEvent.click(saveIssue);

    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
    expect(field).toHaveAccessibleDescription(/Paste a GitHub issue link/);
  });

  it('sends a good address once, with the request id', async () => {
    const sent: SetSupportRequestIssueUrlMutationVariables[] = [];
    mockGraphQLMutation<
      SetSupportRequestIssueUrlMutation,
      SetSupportRequestIssueUrlMutationVariables
    >('SetSupportRequestIssueUrl', (variables) => {
      sent.push(variables);
      return { setSupportRequestIssueUrl: { __typename: 'SupportRequest', id: 'r1' } };
    });
    open(ADMIN);
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'GitHub Issue' }), {
      target: { value: 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Issue' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sent).toEqual([
      { id: 'r1', issueUrl: 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12' },
    ]);
  });

  it('says the issue link was not saved when the save got no answer', async () => {
    mockGraphQLNoAnswer('SetSupportRequestIssueUrl');
    open(ADMIN);
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'GitHub Issue' }), {
      target: { value: 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12' },
    });

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Issue' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(ISSUE_LINK_NOT_SAVED);
  });
});

describe('The sender', () => {
  it('links the name to the user modal over this page for a keeper, keeping the open request, in the list and in the request', () => {
    render(<SupportRequests requests={[ROW]} viewer={ADMIN} />);
    const row = screen.getByRole('row', { name: /The moon icon is missing/ });
    expect(within(row).getByRole('link', { name: 'Ada Wortley' })).toHaveAttribute(
      'href',
      '/keepers/support?user=u1',
    );
    cleanup();
    open(ADMIN);
    expect(within(dialog()).getByRole('link', { name: 'Ada Wortley' })).toHaveAttribute(
      'href',
      '/keepers/support?request=r1&user=u1',
    );
  });

  it('leaves the name as text for a curator, in the list and in the request', () => {
    render(<SupportRequests requests={[{ ...ROW, curatorVisible: true }]} viewer={CURATOR} />);
    const row = screen.getByRole('row', { name: /The moon icon is missing/ });
    expect(within(row).queryByRole('link', { name: 'Ada Wortley' })).toBeNull();
    expect(within(row).getByText('Ada Wortley')).toBeInTheDocument();
    cleanup();
    open(CURATOR, { curatorVisible: true });
    expect(within(dialog()).queryByRole('link', { name: 'Ada Wortley' })).toBeNull();
  });

  it('calls a deleted account that, without a link', () => {
    open(ADMIN, { sender: null });
    expect(within(dialog()).getAllByText('Deleted account').length).toBeGreaterThan(0);
    expect(within(dialog()).queryByRole('link', { name: 'Deleted account' })).toBeNull();
  });
});

describe('An anonymised request', () => {
  // Its sender is the System account: the server sends no sender, and the screens show no Sender field.
  const ANONYMISED: SupportRequestEntry = {
    ...ROW,
    id: 'r2',
    subject: 'Anonymised support request.',
    status: 'closed',
    sender: null,
    anonymised: true,
  };
  const senderCell = (row: HTMLElement) => {
    const column = screen
      .getAllByRole('columnheader')
      .findIndex((header) => header.textContent === 'Sender');
    expect(column).toBeGreaterThan(-1);
    return rowCells(row)[column];
  };

  it('shows the shared empty mark in place of the Sender, and names the link by the subject alone', () => {
    render(<SupportRequests requests={[ROW, ANONYMISED]} viewer={ADMIN} />);
    const ordinary = screen.getByRole('row', { name: /moon icon/ });
    const anonymised = screen.getByRole('row', { name: /Anonymised support request/ });
    expect(senderCell(ordinary)).not.toBeEmptyDOMElement();
    expect(senderCell(anonymised).textContent).toBe(emptyCellMark());
    expect(
      within(anonymised).getByRole('link', { name: 'Anonymised support request.' }),
    ).toBeInTheDocument();
  });

  it('shows no From fact and no message from the sender in the request', () => {
    const thread = (subject: RegExp) =>
      within(screen.getByRole('dialog', { name: subject })).getByRole('region', { name: 'Thread' });
    open(ADMIN);
    const terms = (subject: RegExp) =>
      within(screen.getByRole('dialog', { name: subject }))
        .getAllByRole('term')
        .map((term) => term.textContent);
    expect(terms(/moon icon/)).toContain('From');
    expect(within(thread(/moon icon/)).getAllByRole('listitem')).toHaveLength(1);
    cleanup();
    render(
      <SupportRequests
        requests={[ANONYMISED]}
        viewer={ADMIN}
        opened={{
          ...DETAIL,
          ...ANONYMISED,
          message: '',
          path: null,
          replies: [
            {
              id: 'p1',
              body: '',
              author: null,
              createdAt: new Date('2026-10-30T10:00:00Z'),
              internal: false,
              fromSender: true,
            },
            {
              id: 'p2',
              body: 'Fixed in the next release.',
              author: { id: 'admin-1', name: 'Esme' },
              createdAt: new Date('2026-10-30T11:00:00Z'),
              internal: false,
              fromSender: false,
            },
          ],
        }}
      />,
    );
    expect(terms(/Anonymised support request/)).not.toContain('From');
    const items = within(thread(/Anonymised support request/)).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Fixed in the next release.');
  });
});

describe('A linked issue', () => {
  it('shows the address with an edit control, and opens the field when it is used', () => {
    open(ADMIN, { issueUrl: 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12' });
    expect(within(dialog()).queryByRole('textbox', { name: 'GitHub Issue' })).toBeNull();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Change Issue Address' }));
    expect(within(dialog()).getByRole('textbox', { name: 'GitHub Issue' })).toHaveValue(
      'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12',
    );
  });
});

describe('Resolve', () => {
  it('asks first, and sends the write only on the confirm', async () => {
    const sent = vi.fn(() => ({ saved: { __typename: 'Saved', id: 'r1' } }));
    mockGraphQLMutation('ResolveSupportRequest', sent);
    open(ADMIN);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Resolve' }));
    const question = await resolveQuestion();
    expect(sent).not.toHaveBeenCalled();

    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(sent).not.toHaveBeenCalled();

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Resolve' }));
    fireEvent.click(within(await resolveQuestion()).getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  });

  it('says the request was not resolved when the resolve got no answer', async () => {
    mockGraphQLNoAnswer('ResolveSupportRequest');
    open(ADMIN);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Resolve' }));
    fireEvent.click(within(await resolveQuestion()).getByRole('button', { name: 'Resolve' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(REQUEST_NOT_RESOLVED);
  });
});

describe('What a viewer is shown', () => {
  it('shows a curator the issue link without the control to change it', () => {
    open(CURATOR, {
      curatorVisible: true,
      issueUrl: 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12',
    });
    expect(within(dialog()).getByRole('link', { name: /12/ })).toHaveAttribute(
      'href',
      'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12',
    );
    expect(within(dialog()).queryByRole('button', { name: 'Change Issue Address' })).toBeNull();
    expect(within(dialog()).queryByLabelText('GitHub Issue')).toBeNull();
  });

  it('gives a curator the sender’s name alone, and a signed-out sender no name or address', () => {
    open(CURATOR, { sender: { id: 'u1', name: 'Ada Wortley', email: null } });
    expect(within(dialog()).getAllByText(/Ada Wortley/).length).toBeGreaterThan(0);
    expect(within(dialog()).queryByText(/@/)).toBeNull();
  });

  it('calls a signed-out sender by that and shows a keeper the address', () => {
    const visitor = { id: 's0', name: 'Support, signed out', email: 'visitor@example.test' };
    open(ADMIN, { sender: visitor, signedOut: true });
    expect(within(dialog()).getAllByText(/Signed-out sender/).length).toBeGreaterThan(0);
    expect(within(dialog()).getByText('visitor@example.test')).toBeInTheDocument();
    expect(within(dialog()).queryByText(/Support, signed out/)).toBeNull();
  });

  it('offers a keeper the Time-Out for a signed-out sender with an address, as for a signed-in one', () => {
    const visitor = { id: 's0', name: 'Support, signed out', email: 'visitor@example.test' };
    const { unmount } = open(ADMIN);
    expect(within(dialog()).getByRole('button', { name: 'Time-Out' })).toBeInTheDocument();
    unmount();
    open(ADMIN, { sender: visitor, signedOut: true });
    expect(within(dialog()).getByRole('button', { name: 'Time-Out' })).toBeInTheDocument();
  });

  // Every signed-out request is written as the one stand-in account, so the time-out names the request, whose address the
  // server keys it by, never the stand-in.
  it('sends a signed-out sender’s time-out by the request, not the stand-in account, after asking', async () => {
    const visitor = { id: 's0', name: 'Support, signed out', email: 'visitor@example.test' };
    const byRequest: { requestId: string; note: string }[] = [];
    const byAccount: unknown[] = [];
    mockGraphQLMutation<
      { timeOutSignedOutSender: { __typename: 'SupportTimeout'; id: string } },
      { requestId: string; note: string }
    >('TimeOutSignedOutSender', (variables) => {
      byRequest.push(variables);
      return { timeOutSignedOutSender: { __typename: 'SupportTimeout', id: 't' } };
    });
    mockGraphQLMutation<TimeOutSupportSenderMutation, TimeOutSupportSenderMutationVariables>(
      'TimeOutSupportSender',
      (variables) => {
        byAccount.push(variables);
        return { timeOutSupportSender: { __typename: 'SupportTimeout', id: 't' } };
      },
    );
    open(ADMIN, { sender: visitor, signedOut: true });
    openTimeOut();
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Note/ }), {
      target: { value: 'Repeated sends' },
    });
    fireEvent.change(within(dialog()).getByRole('textbox', { name: /^Message to User/ }), {
      target: { value: 'Please keep each request to one problem.' },
    });
    fireEvent.click(timeOutSubmit());
    confirmTimeOut();

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(byRequest).toHaveLength(1);
    expect(byRequest[0]).toMatchObject({ requestId: 'r1', note: 'Repeated sends' });
    expect(byAccount).toEqual([]);
  });

  it('offers no note or reply on an anonymised request, which the System account owns, and does on another', () => {
    const { unmount } = open(ADMIN);
    expect(within(dialog()).getByLabelText(/^Your Note/)).toBeInTheDocument();
    unmount();
    open(ADMIN, {
      status: 'closed',
      anonymised: true,
      sender: null,
    });
    expect(within(dialog()).queryByLabelText(/^Your (Note|Reply)/)).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: /Send/ })).toBeNull();
    expect(within(dialog()).getByText(/anonymised/)).toBeInTheDocument();
  });

  it('lets a keeper change no setting of an anonymised request, showing its issue as a link, and does on another', () => {
    const ISSUE = 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/12';
    const { unmount } = open(ADMIN, { issueUrl: ISSUE });
    expect(within(dialog()).getByLabelText('Assignee')).toBeInTheDocument();
    expect(
      within(dialog()).getByRole('switch', { name: 'Shared With Curators' }),
    ).toBeInTheDocument();
    expect(
      within(dialog()).getByRole('button', { name: 'Change Issue Address' }),
    ).toBeInTheDocument();
    unmount();
    open(ADMIN, { status: 'closed', anonymised: true, sender: null, issueUrl: ISSUE });
    expect(within(dialog()).queryByLabelText('Assignee')).toBeNull();
    expect(within(dialog()).queryByRole('switch', { name: 'Shared With Curators' })).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Change Issue Address' })).toBeNull();
    expect(within(dialog()).queryByLabelText('GitHub Issue')).toBeNull();
    expect(
      within(within(dialog()).getByRole('region', { name: 'Issue' })).getByRole('link', {
        name: /#12$/,
      }),
    ).toHaveAttribute('href', ISSUE);
  });

  it('gives a keeper every control', () => {
    open(ADMIN);
    for (const name of ['Assignee', 'GitHub Issue', 'For', /^Your Note/]) {
      expect(within(dialog()).getByLabelText(name)).toBeInTheDocument();
    }
    expect(
      within(dialog()).getByRole('switch', { name: 'Shared With Curators' }),
    ).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Resolve' })).toBeInTheDocument();
  });

  it('gives a curator Reply and Resolve on a request assigned to them, and no admin-only control', () => {
    open(CURATOR, { assignee: { id: CURATOR.id, name: 'Curtis' } });
    chooseReply();
    expect(within(dialog()).getByLabelText(/^Your Reply/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Resolve' })).toBeInTheDocument();
    for (const name of ADMIN_ONLY) {
      expect(within(dialog()).queryByLabelText(name)).not.toBeInTheDocument();
    }
    expect(within(dialog()).queryByRole('switch', { name: 'Shared With Curators' })).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Lift' })).toBeNull();
  });

  it('gives a curator reading a request not theirs a note form alone: no Reply, mode choice, waiting switch or Resolve', () => {
    open(CURATOR, { curatorVisible: true, assignee: null });
    expect(within(dialog()).getByText(DETAIL.message)).toBeInTheDocument();
    expect(within(dialog()).queryByLabelText(/^Your Reply/)).toBeNull();
    expect(within(dialog()).queryByRole('radio')).toBeNull();
    expect(within(dialog()).queryByRole('switch', { name: /Waiting on Sender/ })).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Resolve' })).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Reply' })).toBeNull();
    expect(within(dialog()).getByLabelText(/^Your Note/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Add Note' })).toBeInTheDocument();
    for (const name of ADMIN_ONLY) {
      expect(within(dialog()).queryByLabelText(name)).not.toBeInTheDocument();
    }
  });

  it('gives a curator the note form alone on a request assigned to someone else', () => {
    open(CURATOR, { curatorVisible: true, assignee: { id: 'admin-1', name: 'Ada' } });
    expect(within(dialog()).queryByLabelText(/^Your Reply/)).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Resolve' })).toBeNull();
    expect(within(dialog()).getByLabelText(/^Your Note/)).toBeInTheDocument();
  });

  it('sends a curator’s note through the note mutation', async () => {
    const notes: { requestId: string; body: string }[] = [];
    mockGraphQLMutation(
      'AddSupportInternalNote',
      (variables: { requestId: string; body: string }) => {
        notes.push(variables);
        return { addSupportInternalNote: { __typename: 'SupportReply', id: 'n1' } };
      },
    );
    open(CURATOR, { curatorVisible: true, assignee: null });
    fireEvent.change(within(dialog()).getByLabelText(/^Your Note/), {
      target: { value: 'Seen it too' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Add Note' }));
    await waitFor(() => expect(notes).toEqual([{ requestId: 'r1', body: 'Seen it too' }]));
  });
});

describe('The list', () => {
  it('tells two requests with one subject apart by their link names', () => {
    render(
      <SupportRequests
        requests={[ROW, { ...ROW, id: 'r2', sender: { ...BASE } }]}
        viewer={ADMIN}
      />,
    );
    const names = screen
      .getAllByRole('link', { name: /missing from/ })
      .map((link) => link.textContent);
    expect(new Set(names).size).toBe(2);
    expect(screen.getByRole('link', { name: /missing from Ada Wortley/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /missing from Bea Hollis/ })).toBeInTheDocument();
  });

  it('heads the curator column Curators and answers with a word for a reader', () => {
    render(
      <SupportRequests
        requests={[ROW, { ...ROW, id: 'r2', curatorVisible: true }]}
        viewer={ADMIN}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'Curators' })).toBeInTheDocument();
    expect(screen.getByText('Shared')).toBeInTheDocument();
    expect(screen.getByText('Not Shared')).toBeInTheDocument();
  });

  it('gives the number of requests shown in a status line', () => {
    const { rerender } = render(
      <SupportRequests
        requests={[ROW, { ...ROW, id: 'r2' }, { ...ROW, id: 'r3' }]}
        viewer={ADMIN}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('3 Requests');
    rerender(<SupportRequests requests={[ROW]} viewer={ADMIN} />);
    expect(screen.getByRole('status')).toHaveTextContent('1 Request');
    rerender(<SupportRequests requests={[]} viewer={ADMIN} />);
    expect(screen.getByRole('status')).toHaveTextContent('0 Requests');
  });
});

describe('Dates', () => {
  it('are written as the account page writes them, day month year', () => {
    open(ADMIN, {
      status: 'resolved',
      resolvedBy: { id: 'admin-1', name: 'Ada' },
      resolvedAt: new Date('2026-10-27T11:05:00Z'),
      replies: [
        {
          id: 'p1',
          body: 'Seen.',
          author: null,
          createdAt: new Date('2026-10-27T11:05:00Z'),
          internal: false,
          fromSender: false,
        },
      ],
    });
    const d = within(dialog());
    expect(d.getAllByText('27 October 2026, 11:05 am')).toHaveLength(1);
    expect(d.getAllByText(/^27 Oct\b.*11:05 am$/)).toHaveLength(1);
  });
});

describe('Unsaved input in the dialog', () => {
  it('counts a reply as unsaved only when it has more than whitespace', () => {
    open(ADMIN);
    chooseReply();
    const box = within(dialog()).getByLabelText(/^Your Reply/);
    const leavingAsks = (): boolean => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    fireEvent.change(box, { target: { value: '   ' } });
    expect(leavingAsks()).toBe(false);
    fireEvent.change(box, { target: { value: 'Noted.' } });
    expect(leavingAsks()).toBe(true);
  });

  const close = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Close' }));

  it.each([
    ['GitHub Issue', 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/9'],
    [/^Note/, 'Warned twice'],
  ])('asks before closing with %s typed, though the reply is untouched', async (label, value) => {
    open(ADMIN);
    fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } });
    close();
    expect(await screen.findByText('You have unsaved changes. Discard them?')).toBeInTheDocument();
  });

  it('asks before closing with For changed, though the reply is untouched', async () => {
    open(ADMIN);
    openTimeOut();
    choose('For', '1 Week');
    close();
    expect(await screen.findByText('You have unsaved changes. Discard them?')).toBeInTheDocument();
  });

  it('says nothing on closing when nothing was typed', () => {
    open(ADMIN);
    close();
    expect(screen.queryByText(/unsaved changes/)).toBeNull();
  });
});

describe('Status line in the dialog', () => {
  const status = () => dialogStatus();

  it('announces a reply sent', async () => {
    mockGraphQLMutation<ReplyToSupportRequestMutation, ReplyToSupportRequestMutationVariables>(
      'ReplyToSupportRequest',
      () => ({ replyToSupportRequest: { __typename: 'SupportReply', id: 'x' } }),
    );
    open(ADMIN);
    expect(status()).toBeEmptyDOMElement();
    chooseReply();
    fireEvent.change(within(dialog()).getByLabelText(/^Your Reply/), { target: { value: 'Hi' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(status()).toHaveTextContent('Reply sent.'));
  });

  it.each([
    ['assign', 'AssignSupportRequest', 'Request assigned.'],
    ['share', 'SetSupportRequestCuratorVisible', 'Request shared with Curators.'],
    ['link', 'SetSupportRequestIssueUrl', 'Issue address saved.'],
  ])('announces %s', async (action, operation, message) => {
    mockGraphQLMutation(operation, () => ({ saved: { __typename: 'Saved', id: 'r1' } }));
    open(ADMIN);
    const d = within(dialog());
    if (action === 'assign') {
      offerAssignees();
      await chooseAssignee('Curtis');
    }
    if (action === 'share')
      fireEvent.click(d.getByRole('switch', { name: 'Shared With Curators' }));
    if (action === 'link') {
      fireEvent.change(d.getByLabelText('GitHub Issue'), {
        target: { value: 'https://github.com/Aurora-Arctic/Sorrel-and-Salt/issues/9' },
      });
      fireEvent.click(d.getByRole('button', { name: 'Save Issue' }));
    }
    await waitFor(() => expect(status()).toHaveTextContent(message));
  });

  it('announces resolve on the page status line, since the confirm sits over the dialog', async () => {
    mockGraphQLMutation('ResolveSupportRequest', () => ({
      saved: { __typename: 'Saved', id: 'r1' },
    }));
    renderWithQuery(
      <StatusRegionProvider>
        <SupportRequests requests={[ROW]} viewer={ADMIN} opened={DETAIL} />
      </StatusRegionProvider>,
    );
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Resolve' }));
    fireEvent.click(within(await resolveQuestion()).getByRole('button', { name: 'Resolve' }));
    await waitFor(() =>
      expect(
        screen.getAllByRole('status').some((o) => /Request resolved./.test(o.textContent ?? '')),
      ).toBe(true),
    );
  });
});

describe('The views', () => {
  const COUNTS = { needs_staff: 4, mine: 1, unassigned: 2, waiting: 0, resolved: 7, closed: 3 };
  const FILTER = { about: 'bug', view: 'mine', errorCode: '500', sender: 'beta_tester' } as const;

  const views = () =>
    within(screen.getByRole('navigation', { name: 'Support' })).getAllByRole('link');
  // A tab's count is drawn aria-hidden beside a spoken ", n", so a link is named "Label, n".
  const renderTabs = () =>
    render(
      <TabbedPage title="Support" tabs={supportViewTabs(FILTER, COUNTS)} open={supportHref(FILTER)}>
        <p>List</p>
      </TabbedPage>,
    );

  it('are six links in the shared tab row, each with its count, the chosen one the current page', () => {
    renderTabs();
    expect(views()).toHaveLength(6);
    for (const name of [
      'Needs Staff, 4',
      'Mine, 1',
      'Unassigned, 2',
      'Waiting on Sender, 0',
      'Resolved, 7',
      'Closed, 3',
    ]) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
    expect(views().filter((link) => link.getAttribute('aria-current') === 'page')).toEqual([
      screen.getByRole('link', { name: 'Mine, 1' }),
    ]);
  });

  it('keep the other filters in each view address', () => {
    renderTabs();
    expect(screen.getByRole('link', { name: /Closed/ })).toHaveAttribute(
      'href',
      '/keepers/support?about=bug&view=closed&error=500&sender=beta_tester',
    );
  });

  it('open through the shared navigation hook on a plain click, so the wait shows', async () => {
    router.push.mockClear();
    const user = userEvent.setup();
    renderTabs();
    await user.click(screen.getByRole('link', { name: /Closed/ }));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenLastCalledWith(
      '/keepers/support?about=bug&view=closed&error=500&sender=beta_tester',
    );
  });

  it('are given a Sender filter that shows its choice and keeps the view when changed', async () => {
    router.push.mockClear();
    const user = userEvent.setup();
    render(<SupportRequests requests={[ROW]} viewer={ADMIN} filter={{ ...FILTER, sender: '' }} />);
    const group = screen.getByRole('group', { name: 'Sender' });
    expect(within(group).getByRole('radio', { name: 'All' })).toBeChecked();
    await user.click(within(group).getByRole('radio', { name: 'Beta Testers' }));
    expect(router.push).toHaveBeenLastCalledWith(
      '/keepers/support?about=bug&view=mine&error=500&sender=beta_tester',
    );
  });

  it('show the Sender filter as chosen when the address names it', () => {
    render(<SupportRequests requests={[ROW]} viewer={ADMIN} filter={FILTER} />);
    const group = screen.getByRole('group', { name: 'Sender' });
    expect(within(group).getByRole('radio', { name: 'Beta Testers' })).toBeChecked();
    expect(within(group).getByRole('radio', { name: 'All' })).not.toBeChecked();
  });

  it('say in text when the sender wrote last, and mark a beta tester in the Sender cell', () => {
    render(
      <SupportRequests
        requests={[
          { ...ROW, id: 'a', subject: 'First', senderReplied: true, betaTester: true },
          { ...ROW, id: 'b', subject: 'Second' },
        ]}
        viewer={ADMIN}
      />,
    );
    const first = screen.getByRole('row', { name: /First/ });
    expect(within(first).getByRole('button', { name: 'Sender Replied' })).toBeInTheDocument();
    const columns = screen.getAllByRole('columnheader').map((h) => h.textContent);
    const cellIn = (row: HTMLElement, heading: string) => rowCells(row)[columns.indexOf(heading)];
    expect(
      within(cellIn(first, 'Sender')).getByRole('button', { name: 'Beta Tester' }),
    ).toBeInTheDocument();
    expect(
      within(cellIn(first, 'Status')).queryByRole('button', { name: 'Beta Tester' }),
    ).toBeNull();
    expect(
      within(cellIn(first, 'Status')).getByRole('button', { name: 'Sender Replied' }),
    ).toBeInTheDocument();
    const second = screen.getByRole('row', { name: /Second/ });
    expect(within(second).queryByRole('button', { name: 'Sender Replied' })).toBeNull();
    expect(within(second).queryByRole('button', { name: 'Beta Tester' })).toBeNull();
  });
});

describe('Resolved by the sender', () => {
  it('shows a resolved request as an icon named Resolved, and an open one as an icon named Open', () => {
    render(
      <SupportRequests
        requests={[
          { ...ROW, id: 'a', subject: 'Done', status: 'resolved' },
          { ...ROW, id: 'b', subject: 'Fresh', status: 'open' },
        ]}
        viewer={ADMIN}
      />,
    );
    const done = within(screen.getByRole('row', { name: /Done/ }));
    expect(done.getByRole('button', { name: 'Resolved' })).toBeInTheDocument();
    expect(done.queryByText('Resolved')).toBeNull();
    const fresh = within(screen.getByRole('row', { name: /Fresh/ }));
    expect(fresh.queryByRole('button', { name: 'Resolved' })).toBeNull();
    expect(fresh.getByRole('button', { name: 'Open' })).toBeInTheDocument();
    expect(fresh.queryByText('Open')).toBeNull();
  });

  it('shows a request waiting on the sender as an icon named Waiting on Sender, not the words', () => {
    render(
      <SupportRequests
        requests={[{ ...ROW, id: 'w', subject: 'Pending', status: 'waiting_on_sender' }]}
        viewer={ADMIN}
      />,
    );
    const row = within(screen.getByRole('row', { name: /Pending/ }));
    expect(row.getByRole('button', { name: 'Waiting on Sender' })).toBeInTheDocument();
    expect(row.queryByText('Waiting on Sender')).toBeNull();
  });

  it('shows a closed request as an icon named Closed, not the word', () => {
    render(
      <SupportRequests
        requests={[{ ...ROW, id: 'c', subject: 'Shut', status: 'closed' }]}
        viewer={ADMIN}
      />,
    );
    const row = within(screen.getByRole('row', { name: /Shut/ }));
    expect(row.getByRole('button', { name: 'Closed' })).toBeInTheDocument();
    expect(row.queryByText('Closed')).toBeNull();
  });

  it('says so in the list row, and not on a row staff resolved', () => {
    render(
      <SupportRequests
        requests={[
          { ...ROW, id: 'a', subject: 'Own', status: 'resolved', resolvedBySender: true },
          { ...ROW, id: 'b', subject: 'Staff', status: 'resolved' },
        ]}
        viewer={ADMIN}
      />,
    );
    expect(
      within(screen.getByRole('row', { name: /Own/ })).getByRole('button', {
        name: 'Resolved by Sender',
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /Staff/ })).queryByRole('button', {
        name: 'Resolved by Sender',
      }),
    ).toBeNull();
  });

  it('says so in the dialog when the resolver is the sender, and names the resolver otherwise', () => {
    open(ADMIN, {
      status: 'resolved',
      resolvedBy: { id: 'u1', name: 'Ada Wortley' },
      resolvedAt: new Date('2026-10-27T11:05:00Z'),
    });
    expect(within(dialog()).getByText(/^by the sender/)).toBeInTheDocument();
  });

  it('names a staff resolver in the dialog', () => {
    open(ADMIN, {
      status: 'resolved',
      resolvedBy: { id: 'admin-1', name: 'Ada' },
      resolvedAt: new Date('2026-10-27T11:05:00Z'),
    });
    expect(within(dialog()).getByText(/^by Ada/)).toBeInTheDocument();
  });
});

describe('The composer', () => {
  it('opens on an internal note, and a reply must be chosen', () => {
    open(ADMIN);
    expect(within(dialog()).getByRole('radio', { name: 'Internal Note' })).toBeChecked();
    expect(within(dialog()).getByRole('radio', { name: 'Reply' })).not.toBeChecked();
    expect(within(dialog()).getByLabelText(/^Your Note/)).toBeInTheDocument();
    expect(within(dialog()).queryByLabelText(/^Your Reply/)).toBeNull();
    chooseReply();
    expect(within(dialog()).getByLabelText(/^Your Reply/)).toBeInTheDocument();
  });

  it('marks the text required, as a note and as a reply', () => {
    open(ADMIN);
    expect(within(dialog()).getByRole('textbox', { name: /^Your Note/ })).toBeRequired();
    chooseReply();
    expect(within(dialog()).getByRole('textbox', { name: /^Your Reply/ })).toBeRequired();
  });

  it('sends a note through the note mutation, not the reply one', async () => {
    const notes: { requestId: string; body: string }[] = [];
    mockGraphQLMutation(
      'AddSupportInternalNote',
      (variables: { requestId: string; body: string }) => {
        notes.push(variables);
        return { addSupportInternalNote: { __typename: 'SupportReply', id: 'n1' } };
      },
    );
    open(ADMIN);
    fireEvent.change(within(dialog()).getByLabelText(/^Your Note/), {
      target: { value: 'Check the log' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Add Note' }));
    await waitFor(() => expect(notes).toEqual([{ requestId: 'r1', body: 'Check the log' }]));
    await waitFor(() => expect(dialogStatus()).toHaveTextContent('Note added.'));
  });

  it('says the note was not added when the note got no answer', async () => {
    mockGraphQLNoAnswer('AddSupportInternalNote');
    open(ADMIN);
    fireEvent.change(within(dialog()).getByLabelText(/^Your Note/), {
      target: { value: 'Check the log' },
    });

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Add Note' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(NOTE_NOT_ADDED);
  });

  it('shows a note on the thread with an Internal tag and a public reply without one', () => {
    open(ADMIN, {
      replies: [
        {
          id: 'p1',
          body: 'Out loud.',
          author: null,
          createdAt: new Date(),
          internal: false,
          fromSender: false,
        },
        {
          id: 'p2',
          body: 'Quietly.',
          author: null,
          createdAt: new Date(),
          internal: true,
          fromSender: false,
        },
      ],
    });
    const entries = within(dialog()).getAllByRole('listitem');
    const note = entries.find((entry) => within(entry).queryByText('Quietly.'));
    const spoken = entries.find((entry) => within(entry).queryByText('Out loud.'));
    expect(within(note as HTMLElement).getByText(/Internal/)).toBeInTheDocument();
    expect(within(spoken as HTMLElement).queryByText(/Internal/)).toBeNull();
  });
});

describe('The status marks in the Status cell', () => {
  // Each mark is an icon button; the pointer resting on it 300ms opens its tip.
  it.each([
    'Resolved',
    'Sender Replied',
    'Resolved by Sender',
    'Waiting on Sender',
    'Open',
    'Closed',
  ])('show the tip %s when the pointer rests on the mark', (name) => {
    vi.useFakeTimers();
    try {
      render(
        <SupportRequests
          requests={[
            {
              ...ROW,
              id: 'a',
              subject: 'Marked',
              status: 'resolved',
              senderReplied: true,
              resolvedBySender: true,
            },
            { ...ROW, id: 'w', subject: 'Pending', status: 'waiting_on_sender' },
            { ...ROW, id: 'o', subject: 'Fresh', status: 'open' },
            { ...ROW, id: 'c', subject: 'Shut', status: 'closed' },
          ]}
          viewer={ADMIN}
        />,
      );
      const mark = screen.getByRole('button', { name });
      expect(screen.queryByRole('tooltip', { hidden: true })).toBeNull();
      fireEvent.mouseEnter(mark);
      act(() => vi.advanceTimersByTime(300));
      expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(name);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the date columns', () => {
  it('show when each request was created and when the sender last wrote', () => {
    render(<SupportRequests requests={[ROW]} viewer={ADMIN} />);
    const columns = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(columns).toContain('Created');
    expect(columns).toContain('Last From Sender');
    const cells = rowCells(screen.getByRole('row', { name: /The moon icon/ }));
    expect(cells[columns.indexOf('Created')]).toHaveTextContent('29 Oct 2026, 9:00 am');
    expect(cells[columns.indexOf('Last From Sender')]).toHaveTextContent('30 Oct 2026, 2:05 pm');
  });
});

describe('The assignee picker', () => {
  const PAUSED = { id: 'keeper-2', name: 'Petra Vane', paused: true };

  function sentAssigns(): AssignSupportRequestMutationVariables[] {
    const sent: AssignSupportRequestMutationVariables[] = [];
    mockGraphQLMutation<AssignSupportRequestMutation, AssignSupportRequestMutationVariables>(
      'AssignSupportRequest',
      (variables) => {
        sent.push(variables);
        return { assignSupportRequest: { id: 'r1' } };
      },
    );
    return sent;
  }

  it('asks the server nothing until the keeper goes to the box', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const asked = offerAssignees();
      open(ADMIN);
      expect(assigneeBox()).toBeInTheDocument();
      // Longer than the typing debounce, so a search sent on opening would have arrived.
      await act(() => vi.advanceTimersByTimeAsync(400));
      expect(asked).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks the server for the typed name and offers its matches, a person past the first matches among them', async () => {
    const asked = offerAssignees();
    open(ADMIN);
    const box = assigneeBox();
    act(() => box.focus());
    fireEvent.click(box);
    // The precondition: before anything is typed, the server's first matches do not hold the person.
    await assigneeOption(STAFF[0]!.name);
    expect(within(assigneeList()).queryByRole('option', { name: /Zinnia Farwort/ })).toBeNull();

    typeIn(box, 'zinn');

    expect(await assigneeOption('Zinnia Farwort')).toBeInTheDocument();
    expect(asked[asked.length - 1]).toMatchObject({ query: 'zinn' });
    expect(within(assigneeList()).queryByRole('option', { name: /Agnes Testwort/ })).toBeNull();
  });

  it('assigns a person found by typing who was not among the first matches, by id', async () => {
    offerAssignees();
    const sent = sentAssigns();
    open(ADMIN);

    await chooseAssignee('Zinnia Farwort', 'farwort');

    await waitFor(() => expect(sent).toEqual([{ id: 'r1', assigneeId: 'curator-9' }]));
  });

  it('shows the assignee in the box when a request that has one opens', () => {
    open(ADMIN, { assignee: { ...CURTIS, paused: false } });
    expect(assigneeBox()).toHaveValue(CURTIS.name);
  });

  it('shows the box empty when a request with no assignee opens', () => {
    open(ADMIN);
    expect(assigneeBox()).toHaveValue('');
  });

  it('still shows a paused assignee the search no longer offers, and assigns another in their place', async () => {
    offerAssignees();
    const sent = sentAssigns();
    open(ADMIN, { assignee: PAUSED });

    expect(assigneeBox()).toHaveValue(PAUSED.name);
    await chooseAssignee('Curtis');
    await waitFor(() => expect(sent).toEqual([{ id: 'r1', assigneeId: CURTIS.id }]));
  });

  it('unassigns a request when the keeper clears the box', async () => {
    const sent = sentAssigns();
    open(ADMIN, { assignee: { ...CURTIS, paused: false } });
    // The precondition: the request has an assignee to clear.
    expect(assigneeBox()).toHaveValue(CURTIS.name);

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Clear Assignee' }));

    await waitFor(() => expect(sent).toEqual([{ id: 'r1', assigneeId: null }]));
  });

  it('says the request was not assigned when the assignment got no answer', async () => {
    mockGraphQLNoAnswer('AssignSupportRequest');
    open(ADMIN, { assignee: { ...CURTIS, paused: false } });

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Clear Assignee' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(REQUEST_NOT_ASSIGNED);
  });
});

describe('Shared With Curators', () => {
  it('says the visibility was not changed when the change got no answer', async () => {
    mockGraphQLNoAnswer('SetSupportRequestCuratorVisible');
    open(ADMIN);

    fireEvent.click(within(dialog()).getByRole('switch', { name: 'Shared With Curators' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      REQUEST_VISIBILITY_NOT_CHANGED,
    );
  });
});

describe('The error number search', () => {
  const FILTER = { about: 'bug', view: 'mine', errorCode: '', sender: '' } as const;
  const box = () => screen.getByRole('searchbox', { name: 'Error #' });

  // Regression: the box went back to the number searched when its results arrived, losing what was typed meanwhile.
  it('keeps the number typed after a search is sent when that search arrives', () => {
    router.push.mockClear();
    const { rerender } = render(
      <SupportRequests requests={[ROW]} viewer={ADMIN} filter={FILTER} />,
    );
    fireEvent.change(box(), { target: { value: '500' } });
    fireEvent.submit(filterForm('Filter Support Requests'));
    expect(router.push).toHaveBeenLastCalledWith(supportHref({ ...FILTER, errorCode: '500' }));

    fireEvent.change(box(), { target: { value: '5004' } });
    rerender(
      <SupportRequests requests={[ROW]} viewer={ADMIN} filter={{ ...FILTER, errorCode: '500' }} />,
    );

    expect(box()).toHaveValue('5004');
  });
});
