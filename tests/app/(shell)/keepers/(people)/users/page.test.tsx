import { fireEvent, render, screen, within } from '@testing-library/react';
import { longMinuteInZone } from '@/lib/utc';
import { printed } from '../../../../../support/printed-text';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeCursor } from '@/lib/pagination';
import type {
  KeeperOpenedUser,
  KeeperUserRow,
  KeeperUsersPage,
  KeeperUsersQuery,
} from '@/modules/identity';
import { filterForm, sent } from '../../../../../support/filter-form';
import { emptyCellMark, rowCells } from '../../../../../support/table';
import { requireAdminSession } from '../../../../../support/request-session';
import { router } from '../../../../../support/next-navigation';
import { itCutsALongSearch, queriesIn } from '../../../../../support/search-cap';

vi.mock('@/lib/request-session', () => import('../../../../../support/request-session'));

// The page reads through one service; the action slot beside it still reads the pause state.
const getKeeperUsersPage = vi.fn();
const adminRoleChangePauseState = vi.fn();
vi.mock('@/modules/identity', () => ({ adminRoleChangePauseState, getKeeperUsersPage }));

// The page reaches neither module itself: an empty mock fails any read of one.
vi.mock('@/modules/coven', () => ({}));
vi.mock('@/modules/support', () => ({}));

const { default: AdminUsersPage } = await import('@/app/(shell)/keepers/(people)/users/page');
const { default: UsersAction } = await import('@/app/(shell)/keepers/(people)/@action/users/page');

const ADMIN = { userId: '6f1c2d4e-9b8a-4c3d-8e7f-0a1b2c3d4e5f', role: 'admin' } as const;

const idOf = (index: number) =>
  `00000000-0000-0000-0000-0000000000${String(index).padStart(2, '0')}`;

const row = (index: number, extra: Partial<KeeperUserRow> = {}): KeeperUserRow => ({
  id: idOf(index),
  name: `Listed Fixture ${String(index).padStart(2, '0')}`,
  email: `listed-${index}@users.test`,
  role: 'user',
  canCreateWorkspace: false,
  createdAt: new Date('2026-03-04T05:06:07Z'),
  emailVerified: true,
  agreedTermsVersion: null,
  agreedDisclaimerVersion: null,
  agreedEthicsVersion: null,
  providers: [],
  hasPasskey: false,
  primaryAdmin: false,
  ...extra,
});

const cursorOf = (index: number) => encodeCursor({ key: [row(index).name], id: idOf(index) });

const VIEWING_01 = 'User, Listed Fixture 01, listed-1@users.test';

const opened = (extra: Partial<KeeperOpenedUser> = {}): KeeperOpenedUser => {
  const { supportTimeout: _t, accessPause: _p, ...user } = row(1, { hasPasskey: true });
  return {
    user,
    memberships: [
      {
        workspaceId: '11111111-2222-4333-8444-555555555555',
        name: 'Fixture Coven',
        slug: 'fixture-coven',
        role: 'owner',
        joinedAt: new Date('2026-04-05T06:07:08Z'),
      },
    ],
    timeouts: [],
    pauses: [],
    ...extra,
  };
};

function answer(extra: Partial<KeeperUsersPage> = {}): KeeperUsersPage {
  return {
    users: [row(1, { providers: ['google'] }), row(2)],
    pageInfo: {
      startCursor: cursorOf(1),
      endCursor: cursorOf(2),
      hasNextPage: false,
      hasPreviousPage: false,
    },
    position: { page: 1, pages: 1 },
    totalCount: 2,
    canImpersonate: false,
    opened: undefined,
    ...extra,
  };
}

async function renderPage(params: Record<string, string> = {}) {
  const [action, page] = await Promise.all([
    UsersAction(),
    AdminUsersPage({ searchParams: Promise.resolve(params) }),
  ]);
  render(
    <>
      {action}
      {page}
    </>,
  );
}

function cellUnder(name: string, heading: string): HTMLElement {
  const headings = screen.getAllByRole('columnheader').map((header) => header.textContent);
  const found = screen.getByRole('row', { name: new RegExp(name) });
  return rowCells(found)[headings.indexOf(heading)] as HTMLElement;
}

function lastAsk(): KeeperUsersQuery {
  return getKeeperUsersPage.mock.calls[getKeeperUsersPage.mock.calls.length - 1]?.[1];
}

beforeEach(() => {
  requireAdminSession.mockReset();
  requireAdminSession.mockResolvedValue(ADMIN);
  getKeeperUsersPage.mockReset();
  getKeeperUsersPage.mockResolvedValue(answer());
  adminRoleChangePauseState.mockReset();
  adminRoleChangePauseState.mockResolvedValue({ paused: false, canToggle: false });
});

describe("the /keepers/users page's search", () => {
  itCutsALongSearch({
    open: (query) => renderPage({ query }),
    searched: queriesIn(getKeeperUsersPage),
    box: () => screen.getByLabelText('Name or Email'),
  });
});

describe('the /keepers/users page', () => {
  it('renders nothing, and reads nothing, when the guard refuses', async () => {
    requireAdminSession.mockRejectedValue(new Error('forbidden'));

    await expect(renderPage()).rejects.toThrow('forbidden');
    expect(getKeeperUsersPage).not.toHaveBeenCalled();
    expect(adminRoleChangePauseState).not.toHaveBeenCalled();
  });

  it("asks the service once, as the guard's session, for the first page with no filter and no user", async () => {
    await renderPage();

    expect(getKeeperUsersPage).toHaveBeenCalledExactlyOnceWith(ADMIN, {
      query: '',
      awaitingApproval: false,
      role: undefined,
      timedOut: false,
      paused: false,
      after: undefined,
      before: undefined,
      user: undefined,
    });
  });

  it('shows each user with the providers the service read for them', async () => {
    await renderPage();

    expect(cellUnder('Listed Fixture 01', 'Logins')).toHaveTextContent('Google');
    expect(cellUnder('Listed Fixture 02', 'Logins').textContent).toBe(emptyCellMark());
  });

  it('marks the rows the service says hold a passkey', async () => {
    getKeeperUsersPage.mockResolvedValue(answer({ users: [row(1), row(2, { hasPasskey: true })] }));
    await renderPage();

    expect(screen.getByRole('cell', { name: /Passkey/ })).toBe(
      cellUnder('Listed Fixture 02', 'Logins'),
    );
  });

  it('marks each row with the standing time-out and pause the service read for it', async () => {
    const until = new Date('2026-11-20T09:30:00Z');
    getKeeperUsersPage.mockResolvedValue(
      answer({
        users: [
          row(1, { supportTimeout: { until } }),
          row(2, { supportTimeout: { until: null }, accessPause: { until: null } }),
        ],
      }),
    );
    await renderPage();

    expect(
      within(cellUnder('Listed Fixture 01', 'Support')).getByText(
        `Timed out until ${printed(longMinuteInZone(until))}`,
      ),
    ).toBeInTheDocument();
    expect(
      within(cellUnder('Listed Fixture 01', 'Access')).getByText('Not paused'),
    ).toBeInTheDocument();
    expect(
      within(cellUnder('Listed Fixture 02', 'Support')).getByText('Timed out with no end date'),
    ).toBeInTheDocument();
    expect(
      within(cellUnder('Listed Fixture 02', 'Access')).getByText('Paused with no end date'),
    ).toBeInTheDocument();
  });

  it('labels the row the service says is the primary keeper, and no other', async () => {
    getKeeperUsersPage.mockResolvedValue(
      answer({ users: [row(1), row(2, { primaryAdmin: true })] }),
    );

    await renderPage();

    const primary = screen.getByRole('row', { name: /Listed Fixture 02/ });
    expect(within(primary).getByText('Primary Keeper')).toBeInTheDocument();
    const other = screen.getByRole('row', { name: /Listed Fixture 01/ });
    expect(within(other).queryByText('Primary Keeper')).not.toBeInTheDocument();
  });

  it('states whether keeper changes are paused, asked as the guard’s session', async () => {
    adminRoleChangePauseState.mockResolvedValue({ paused: true, canToggle: true });

    await renderPage();

    expect(adminRoleChangePauseState).toHaveBeenCalledWith(ADMIN);
    expect(screen.getByRole('button', { name: 'Resume Keeper Changes' })).toBeEnabled();
  });

  it('turns the search parameters into the filter', async () => {
    // `?awaiting` arrives as an empty string.
    await renderPage({ query: 'fixture', awaiting: '' });

    expect(lastAsk()).toMatchObject({ query: 'fixture', awaitingApproval: true });
    expect(screen.getByLabelText('Name or Email')).toHaveValue('fixture');
    expect(screen.getByRole('switch', { name: 'Needs Approval' })).toBeChecked();
  });

  it('reads ?timed-out and ?paused as the time-out and pause filters', async () => {
    await renderPage({ 'timed-out': '', paused: '' });

    expect(lastAsk()).toMatchObject({ awaitingApproval: false, timedOut: true, paused: true });
    expect(screen.getByRole('switch', { name: 'Support Timed Out' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Access Paused' })).toBeChecked();
  });

  // A flag by presence: an older link's `awaiting=1` reads as the bare one.
  it('reads awaiting with a value as awaiting', async () => {
    await renderPage({ awaiting: '1' });

    expect(lastAsk()).toMatchObject({ awaitingApproval: true });
  });

  it('asks on after a cursor, and back before one', async () => {
    const cursor = cursorOf(25);

    await renderPage({ after: cursor });
    expect(lastAsk()).toMatchObject({ after: cursor, before: undefined });

    await renderPage({ before: cursor });
    expect(lastAsk()).toMatchObject({ after: undefined, before: cursor });
  });

  it('reads ?role as the role filter', async () => {
    await renderPage({ role: 'admin' });

    expect(lastAsk()).toMatchObject({ role: 'admin' });
    expect(filterSends('role')).toBe('admin');
  });

  // Only a hand-edited address carries one, so it filters nothing rather than erring.
  it('reads a role it does not know as no role', async () => {
    await renderPage({ role: 'wizard' });

    expect(lastAsk().role).toBeUndefined();
    expect(filterSends('role')).toBe('');
  });

  it('links the pages either side, keeping the filter', async () => {
    getKeeperUsersPage.mockResolvedValue(
      answer({
        users: Array.from({ length: 25 }, (_, index) => row(index + 1)),
        pageInfo: {
          startCursor: cursorOf(1),
          endCursor: cursorOf(25),
          hasNextPage: true,
          hasPreviousPage: true,
        },
        position: { page: 2, pages: 3 },
        totalCount: 60,
      }),
    );

    await renderPage({
      query: 'listed',
      awaiting: '',
      role: 'user',
      'timed-out': '',
      paused: '',
      after: cursorOf(0),
    });

    const filter = '/keepers/users?query=listed&awaiting&role=user&timed-out&paused';
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      `${filter}&after=${encodeURIComponent(cursorOf(25))}`,
    );
    expect(screen.getByRole('link', { name: 'Prev' })).toHaveAttribute(
      'href',
      `${filter}&before=${encodeURIComponent(cursorOf(1))}`,
    );
  });
});

describe('the /keepers/users page, the user modal', () => {
  it('asks the service for the user ?user= names, and shows them and their covens in the modal', async () => {
    getKeeperUsersPage.mockResolvedValue(answer({ opened: opened() }));
    await renderPage({ query: 'listed', user: idOf(1) });

    expect(getKeeperUsersPage).toHaveBeenCalledExactlyOnceWith(
      ADMIN,
      expect.objectContaining({ query: 'listed', user: idOf(1) }),
    );
    const dialog = screen.getByRole('dialog', { name: VIEWING_01 });
    expect(within(dialog).getAllByText('Passkey')[0]).toBeInTheDocument();
    expect(
      within(within(dialog).getByRole('list', { name: 'Covens' })).getByRole('listitem'),
    ).toHaveTextContent('Fixture Coven');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('names who set and lifted each of the user’s access pauses the service read', async () => {
    getKeeperUsersPage.mockResolvedValue(
      answer({
        opened: opened({
          pauses: [
            {
              id: 'p1',
              until: null,
              note: null,
              createdAt: new Date('2026-08-01T00:00:00Z'),
              liftedAt: new Date('2026-08-02T00:00:00Z'),
              setBy: { id: idOf(3), name: 'Ash Warden' },
              liftedBy: { id: idOf(4), name: 'Ivy Keeper' },
            },
          ],
        }),
      }),
    );
    await renderPage({ user: idOf(1) });

    const access = within(screen.getByRole('dialog', { name: VIEWING_01 })).getByRole('region', {
      name: 'Site Access',
    });
    fireEvent.click(within(access).getByRole('button', { name: 'Site Access', expanded: false }));
    expect(within(access).getByRole('button', { name: 'Pause Access' })).toBeInTheDocument();
    expect(
      within(within(access).getByRole('list', { name: 'Earlier Pauses' })).getByRole('listitem'),
    ).toHaveTextContent('Set by Ash Warden · Lifted by Ivy Keeper');
  });

  // The service gives no pauses for the primary keeper and for the keeper's own account.
  it('draws no Site Access section where the service gives the user no pauses', async () => {
    getKeeperUsersPage.mockResolvedValue(answer({ opened: opened({ pauses: undefined }) }));
    await renderPage({ user: idOf(1) });

    expect(screen.getByRole('dialog', { name: VIEWING_01 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Site Access' })).toBeNull();
  });

  it('opens no modal, and asks for no user, without ?user=', async () => {
    await renderPage();

    expect(lastAsk().user).toBeUndefined();
    expect(screen.getByRole('row', { name: /Listed Fixture 01/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('links each name to its modal, keeping the filter', async () => {
    await renderPage({ query: 'listed', role: 'user' });

    expect(screen.getByRole('link', { name: 'Listed Fixture 02' })).toHaveAttribute(
      'href',
      `/keepers/users?query=listed&role=user&user=${idOf(2)}`,
    );
  });

  // Opened from a cards screen, Close goes back to that screen; from the list, or a `from` outside the set, back to the list.
  it.each([
    ['invitation-cards', '/keepers/invitation-cards'],
    [undefined, '/keepers/users?query=listed'],
    ['https://elsewhere.test', '/keepers/users?query=listed'],
  ])('closes a modal opened from %s to %s', async (from, closeTo) => {
    getKeeperUsersPage.mockResolvedValue(answer({ opened: opened() }));
    await renderPage({ query: 'listed', user: idOf(1), ...(from && { from }) });

    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }),
    );

    expect(router.replace).toHaveBeenCalledWith(closeTo, { scroll: false });
  });

  // Hand-edited, copied wrong, a user the service finds none of, or the seed's bootstrap user, which is live and off
  // the list: the list beneath is still the page asked for.
  it.each(['not-an-id', idOf(9)])(
    'says the address names no user, and opens no modal, when the service opens none for ?user=%s',
    async (raw) => {
      await renderPage({ user: raw });

      expect(lastAsk().user).toBe(raw);
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('row', { name: /Listed Fixture 01/ })).toBeInTheDocument();
    },
  );
});

describe('the /keepers/users page, impersonation', () => {
  it('offers it on each row where the service says impersonation is on', async () => {
    getKeeperUsersPage.mockResolvedValue(answer({ canImpersonate: true }));
    await renderPage();

    expect(
      screen.getByRole('button', { name: 'Impersonate Listed Fixture 01' }),
    ).toBeInTheDocument();
  });

  it('offers it on no row where the service says impersonation is off', async () => {
    await renderPage();

    expect(screen.getByRole('row', { name: /Listed Fixture 01/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Impersonate / })).not.toBeInTheDocument();
  });
});

// The page is keeper-only by its guard; the link's own conditions are the deploy and staging's origin.
describe('the /keepers/users page, the link to the same user on staging', () => {
  const STAGING = 'https://staging.fixture.test';
  const toStaging = `${STAGING}/keepers/users?user=${idOf(1)}`;
  const linksTo = (href: string) =>
    within(screen.getByRole('dialog', { name: VIEWING_01 }))
      .queryAllByRole('link')
      .filter((link) => link.getAttribute('href') === href);

  afterEach(() => vi.unstubAllEnvs());

  it("links the opened user's modal to the same user on staging, on production with staging's origin set", async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('STAGING_ORIGIN', STAGING);
    getKeeperUsersPage.mockResolvedValue(answer({ opened: opened() }));
    await renderPage({ query: 'listed', user: idOf(1) });

    expect(linksTo(toStaging)).toHaveLength(1);
  });

  it.each([
    ['on staging', { VERCEL_ENV: 'preview', STAGING_ORIGIN: STAGING }],
    ['with no origin for staging', { VERCEL_ENV: 'production', STAGING_ORIGIN: '' }],
  ])('draws no link to staging %s', async (_where, env) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    getKeeperUsersPage.mockResolvedValue(answer({ opened: opened() }));
    await renderPage({ user: idOf(1) });

    expect(screen.getByRole('dialog', { name: VIEWING_01 })).toBeInTheDocument();
    expect(linksTo(toStaging)).toHaveLength(0);
  });
});

function filterSends(name: string): string | null {
  return new URLSearchParams(sent(filterForm('Filter Users'))).get(name);
}
