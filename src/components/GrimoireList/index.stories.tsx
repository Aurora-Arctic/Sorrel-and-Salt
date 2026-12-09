import type { Meta } from '@storybook/nextjs-vite';
import type { Route } from 'next';
import type { ReactElement, ReactNode } from 'react';
import { cardCategories, GRIMOIRE_CATEGORIES } from '../../../.storybook/grimoire-fixtures';
import { useSteps } from '../../../.storybook/press';
import { route } from '../../../.storybook/route';
import { ShellFrame } from '../../../.storybook/shell-frame';
import NewSpellAction from '../../app/(shell)/coven/[slug]/grimoire/(list)/new-spell-action';
import { ListSkeleton } from '../ListFrame/skeleton';
import TabbedPage from '../TabbedPage';
import { slugify } from '../../lib/slugify';
import GrimoireList from '.';
import { GRIMOIRE_PARAMS } from './params';
import type { GrimoireFacets, GrimoireListFilter, GrimoireListProps, GrimoireSpell } from './types';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Grimoire / Grimoire List',
} satisfies Meta;
export default meta;

const COVEN = '/coven/fixture-coven/grimoire';
const SPELLS_PATH = route('/coven/fixture-coven/grimoire');
const DRAFTS_PATH = route('/coven/fixture-coven/grimoire/drafts');

const NO_FILTER: GrimoireListFilter = GRIMOIRE_PARAMS.read({});

const CATEGORIES: GrimoireListProps['categories'] = GRIMOIRE_CATEGORIES.map((category, i) => ({
  ...category,
  slug: slugify(category.name),
  count: Math.max(0, 6 - i),
}));

const FACETS: GrimoireFacets = {
  moonPhases: [
    { value: 'Full Moon', label: 'Full Moon', count: 3 },
    { value: 'Waxing Gibbous', label: 'Waxing Gibbous', count: 2 },
    { value: 'New Moon', label: 'New Moon', count: 1 },
  ],
  daysOfWeek: [
    { value: 'Monday', label: 'Monday', count: 2 },
    { value: 'Friday', label: 'Friday', count: 1 },
  ],
  visibilities: [
    { value: 'private', label: 'Private', count: 1 },
    { value: 'workspace', label: 'Shared', count: 5 },
  ],
  makers: [
    { value: 'user-a', label: 'Testa Owner', count: 4 },
    { value: 'user-b', label: 'Mocka Member', count: 2 },
  ],
  celestialBodies: [{ value: 'Testmars', label: 'Testmars', count: 1 }],
  zodiac: [{ value: 'Testaries', label: 'Testaries', count: 1 }],
  deities: [
    { value: 'testhecate-testgreek', label: 'Testhecate', group: 'Testgreek', count: 2 },
    { value: 'typed:Testmars', label: 'Testmars', count: 1 },
  ],
  elements: [{ value: 'fire', label: 'Fire', count: 2 }],
  colors: [{ value: 'Testred', label: 'Testred', count: 1 }],
};

const spell = (
  id: string,
  title: string | null,
  over: Partial<GrimoireSpell> = {},
  categories: string[] = ['Protection', 'Clarity'],
): GrimoireSpell => {
  const status = over.status ?? 'complete';
  return {
    id,
    title,
    intent: 'To keep the house and everyone under its roof safe through the winter.',
    status,
    visibility: 'workspace',
    categories: cardCategories(...categories),
    lookHref: `${COVEN}?spell=${id}` as Route,
    editHref: `${COVEN}?edit=${id}` as Route,
    lastEdit: { by: 'Testa Owner', at: '2026-10-20T10:00:00Z' },
    ...(status === 'complete' && {
      workingCount: 2,
      recordWorking: {
        workspaceId: 'fixture-coven',
        recorder: { userId: 'user-a', name: 'Testa Owner' },
      },
    }),
    more: {
      workspaceId: 'fixture-coven',
      covenSlug: 'fixture-coven',
      deletedHref: SPELLS_PATH,
      canDuplicate: true,
      canDelete: true,
    },
    ...over,
  };
};

const SPELLS: GrimoireSpell[] = [
  spell('spell-hearth', 'Hearth Warding Jar'),
  spell('spell-clear', 'Clear Sight Sachet', { visibility: 'private' }, ['Clarity', 'Air']),
  spell('spell-luck', 'Fixture Luck Pouch', { intent: null }, ['Luck']),
  spell('spell-calm', 'Mockleaf Calming Oil', { workingCount: 0 }, []),
];

const DRAFTS: GrimoireSpell[] = [
  spell('draft-dream', 'Dreaming Sachet', { status: 'draft' }, ['Dreams']),
  spell('draft-untitled', null, { status: 'draft', visibility: 'private', intent: null }, []),
];

const Page = ({
  drafts = false,
  children,
}: {
  drafts?: boolean;
  children: ReactNode;
}): ReactElement => (
  <ShellFrame area="coven" open={drafts ? DRAFTS_PATH : SPELLS_PATH}>
    <TabbedPage
      title="Grimoire"
      tabs={[
        {
          href: SPELLS_PATH,
          label: 'Spells',
          skeleton: (
            <ListSkeleton filter="Filter Spells" label="Spells" card="spell" density="compact" />
          ),
        },
        {
          href: DRAFTS_PATH,
          label: 'Drafts',
          skeleton: (
            <ListSkeleton filter="Filter Spells" label="Spells" card="spell" density="compact" />
          ),
        },
      ]}
      action={<NewSpellAction covenName="Fixture Coven" />}
    >
      {children}
    </TabbedPage>
  </ShellFrame>
);

const Tab = ({
  drafts = false,
  spells = drafts ? DRAFTS : SPELLS,
  filter = NO_FILTER,
  total = spells.length,
  page,
  canCreate = true,
}: {
  drafts?: boolean;
  spells?: readonly GrimoireSpell[];
  filter?: GrimoireListFilter;
  total?: number;
  page?: { at: number; of: number };
  canCreate?: boolean;
}): ReactElement => {
  const path = drafts ? DRAFTS_PATH : SPELLS_PATH;
  return (
    <Page drafts={drafts}>
      <GrimoireList
        path={path}
        workspaceId="fixture-coven"
        covenSlug="fixture-coven"
        status={drafts ? 'draft' : 'complete'}
        canCreate={canCreate}
        spells={spells}
        filter={filter}
        categories={CATEGORIES}
        facets={FACETS}
        total={total}
        {...(page && {
          position: { page: page.at, pages: page.of },
          ...(page.at > 1 && { previousHref: `${path}?before=cursor` as Route }),
          ...(page.at < page.of && { nextHref: `${path}?after=cursor` as Route }),
        })}
      />
    </Page>
  );
};

const PICKED: GrimoireListFilter = {
  ...NO_FILTER,
  categories: ['protection', 'clarity'],
  categoryMode: 'any',
  moonPhases: ['Full Moon'],
  daysOfWeek: ['Monday'],
  visibility: 'private',
  makers: ['user-a'],
};

const FiltersOpen = (): ReactElement => {
  useSteps([() => document.querySelector<HTMLButtonElement>('.facet-panel__button')?.click()]);
  return (
    <div style={{ minHeight: '40rem' }}>
      <Tab spells={SPELLS.slice(1, 2)} filter={PICKED} total={1} />
    </div>
  );
};

const STATES: Record<string, ReactNode> = {
  Spells: <Tab />,
  Drafts: <Tab drafts />,
  'No Spells': <Tab spells={[]} />,
  'No Drafts': <Tab drafts spells={[]} />,
  'No Spells For An Observer': <Tab spells={[]} canCreate={false} />,
  'No Drafts For A Viewer': <Tab drafts spells={[]} canCreate={false} />,
  'No Matches': <Tab spells={[]} filter={{ ...PICKED, query: 'nothing' }} total={0} />,
  'First Page': <Tab page={{ at: 1, of: 3 }} total={60} />,
  'Middle Page': <Tab page={{ at: 2, of: 3 }} total={60} />,
  'Last Page': <Tab spells={SPELLS.slice(0, 2)} page={{ at: 3, of: 3 }} total={50} />,
  'Facets and Categories Picked': <Tab spells={SPELLS.slice(1, 2)} filter={PICKED} total={1} />,
  'Filters Open With Picks': <FiltersOpen />,
};

export const States: Story = {
  args: { state: 'Spells' },
  argTypes: { state: { control: 'select', options: Object.keys(STATES), mapping: STATES } },
  render: ({ state }) => <div>{state}</div>,
};
