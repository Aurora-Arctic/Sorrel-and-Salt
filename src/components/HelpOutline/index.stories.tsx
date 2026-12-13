import type { Meta } from '@storybook/nextjs-vite';
import type { Route } from 'next';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import {
  OrderHelpFaqDocument,
  OrderHelpSubPagesDocument,
  SetHelpArticleShownDocument,
} from '@/gql/graphql';
import { keeperHelpEditPath } from '@/lib/help-paths';
import {
  answerMutation,
  hangOperation,
  refusal,
  useMockHandlers,
} from '../../../.storybook/mock-api';
import { press, useSteps } from '../../../.storybook/press';
import HelpOutline from '.';
import type { HelpOutlineProps } from './types';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Admin / Help Outline',
} satisfies Meta;
export default meta;

const row = (id: string, title: string, over = {}) => ({
  id,
  title,
  kind: 'article' as const,
  audience: 'public' as const,
  position: 1,
  shown: true,
  editHref: keeperHelpEditPath(id) as Route,
  ...over,
});

const GUIDES = [
  {
    ...row('guide-1', 'Testwort Basics', { kind: 'guide' }),
    subPages: 2,
    href: '/keepers/help?guide=guide-1' as const,
    current: true,
  },
  {
    ...row('guide-2', 'Testwort Stock', { kind: 'guide', audience: 'staff', position: 2 }),
    subPages: 0,
    href: '/keepers/help?guide=guide-2' as const,
    current: false,
  },
];
const ORDER = GUIDES.map(({ id, title, audience, shown }) => ({ id, title, audience, shown }));
const OTHERS = [
  { label: 'FAQ', count: 2, href: '/keepers/help?view=faq' as const, current: false },
  { label: 'Glossary', count: 3, href: '/keepers/help?view=glossary' as const, current: false },
] as const;
const FILTER = { query: '', kind: '', audience: '', shown: 'all' } as const;

const SUB_PAGES = [
  { ...row('sub-1', 'Adding Testwort', { position: 1 }), index: 0 },
  { ...row('sub-2', 'Removing Testwort', { position: 2, shown: false }), index: 1 },
];

const CHOSEN = {
  ...GUIDES[0],
  address: '/help/testwort-basics',
  place: 1,
  of: 2,
  subPages: SUB_PAGES,
  order: SUB_PAGES.map(({ id }) => id),
  addSubPageHref: '/keepers/help/new?parent=guide-1' as const,
};

const FAQ_ROWS = [
  { ...row('faq-1', 'Where Does Testwort Go?', { kind: 'faq' }), index: 0 },
  { ...row('faq-2', 'Who Can Edit Testwort?', { kind: 'faq', audience: 'keeper' }), index: 1 },
];

const PANES: Record<string, HelpOutlineProps['pane']> = {
  guide: { kind: 'guide', guide: CHOSEN },
  article: { kind: 'guide', guide: { ...CHOSEN, kind: 'article', subPages: [], order: [] } },
  faq: {
    kind: 'faq',
    rows: FAQ_ROWS,
    order: FAQ_ROWS.map(({ id }) => id),
    address: '/help/faq',
  },
  glossary: {
    kind: 'glossary',
    rows: [row('term-1', 'Testwort', { kind: 'term' }), row('term-2', 'Wortlet', { kind: 'term' })],
    address: '/help/glossary',
  },
  search: {
    kind: 'search',
    rows: [
      { ...SUB_PAGES[0], guideTitle: 'Testwort Basics' },
      { ...GUIDES[0], guideTitle: null },
    ],
  },
  empty: { kind: 'empty' },
};

const MOVED: readonly RequestHandler[] = [
  answerMutation(OrderHelpSubPagesDocument, () => ({ updateHelpArticle: { id: 'guide-1' } })),
  answerMutation(OrderHelpFaqDocument, () => ({
    orderHelpFaq: [{ id: 'faq-1' }, { id: 'faq-2' }],
  })),
  answerMutation(SetHelpArticleShownDocument, () => ({ setHelpArticleShown: { id: 'sub-1' } })),
];
const MOVING: readonly RequestHandler[] = [hangOperation('mutation', OrderHelpSubPagesDocument)];
// An unexpected server error leaves masked: Yoga's own message, and no code.
const MOVE_REFUSED: readonly RequestHandler[] = [
  answerMutation(OrderHelpSubPagesDocument, () => refusal({ message: 'Unexpected error.' })),
];

const Outline = ({
  pane,
  answers = MOVED,
  steps = [],
  filter = FILTER,
}: {
  pane: HelpOutlineProps['pane'];
  answers?: readonly RequestHandler[];
  steps?: readonly (() => void)[];
  filter?: HelpOutlineProps['filter'];
}): ReactElement => {
  useMockHandlers(answers);
  useSteps(steps);
  return (
    <main className="page-frame">
      <HelpOutline filter={filter} guides={GUIDES} others={OTHERS} order={ORDER} pane={pane} />
    </main>
  );
};

const moveFirstDown = () => press('Move Down Adding Testwort');

const OUTLINE_STATES: Record<string, ReactNode> = {
  Guide: <Outline pane={PANES.guide} />,
  Article: <Outline pane={PANES.article} />,
  FAQ: <Outline pane={PANES.faq} />,
  Glossary: <Outline pane={PANES.glossary} />,
  'Search Results': <Outline pane={PANES.search} filter={{ ...FILTER, query: 'testwort' }} />,
  'No Matches': <Outline pane={PANES.empty} />,
  'Reorder Guides': <Outline pane={PANES.guide} steps={[() => press('Reorder Guides')]} />,
  'Move Saving': <Outline pane={PANES.guide} answers={MOVING} steps={[moveFirstDown]} />,
  'Move Saved': <Outline pane={PANES.guide} steps={[moveFirstDown]} />,
  'Move Refused': <Outline pane={PANES.guide} answers={MOVE_REFUSED} steps={[moveFirstDown]} />,
};

export const States: Story = {
  args: { state: 'Guide' },
  argTypes: {
    state: { control: 'select', options: Object.keys(OUTLINE_STATES), mapping: OUTLINE_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
