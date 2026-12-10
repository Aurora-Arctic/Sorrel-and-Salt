import type { Meta } from '@storybook/nextjs-vite';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import { HelpRenameEffectsDocument, UpdateHelpArticleDocument } from '@/gql/graphql';
import {
  answerMutation,
  answerQuery,
  refusal,
  useMockHandlers,
} from '../../../.storybook/mock-api';
import { press, setInputValue, useSteps } from '../../../.storybook/press';
import HelpArticleForm, { NewHelpArticleForm } from '.';
import type { HelpArticleFormValue, HelpGuideChoice, HelpSubPageChoice } from './types';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Admin / Help Article Form',
} satisfies Meta;
export default meta;

const GUIDES: readonly HelpGuideChoice[] = [
  {
    id: 'guide-1',
    title: 'Testwort Basics',
    slug: 'testwort-basics',
    audience: 'public',
    subPages: 2,
  },
  {
    id: 'guide-2',
    title: 'Testwort Stock',
    slug: 'testwort-stock',
    audience: 'staff',
    subPages: 0,
  },
];
const SUB: readonly HelpSubPageChoice[] = [
  {
    id: 'article-1',
    title: 'Adding Testwort',
    audience: 'public',
    parentId: 'guide-1',
    parentTitle: 'Testwort Basics',
  },
  {
    id: 'article-2',
    title: 'Removing Testwort',
    audience: 'public',
    parentId: 'guide-1',
    parentTitle: 'Testwort Basics',
  },
];
const CANDIDATES: readonly HelpSubPageChoice[] = [
  ...SUB,
  {
    id: 'article-3',
    title: 'Counting Testwort',
    audience: 'staff',
    parentId: null,
    parentTitle: null,
  },
];

const ARTICLE: HelpArticleFormValue = {
  id: 'article-1',
  kind: 'article',
  title: 'Adding Testwort',
  slug: 'adding-testwort',
  summary: 'How to add a Testwort to your stock.',
  searchTerms: 'new, create',
  body: 'Press **Add**, name the Testwort, and save it.',
  audience: 'public',
  parentId: 'guide-1',
  position: 1,
  shown: true,
  subPages: [],
};
const GUIDE: HelpArticleFormValue = {
  ...ARTICLE,
  id: 'guide-1',
  kind: 'guide',
  title: 'Testwort Basics',
  slug: 'testwort-basics',
  summary: 'Everything to know about Testwort.',
  parentId: null,
  position: null,
  subPages: SUB,
};

// Renaming asks the server what the new address breaks; this answer says nothing does, so Save goes straight on.
const NO_EFFECTS = answerQuery(HelpRenameEffectsDocument, () => ({
  helpRenameEffects: { oldPath: '/help/x', newPath: '/help/y', articles: [], quickLinks: [] },
}));
const SAME_ADDRESS: readonly RequestHandler[] = [
  NO_EFFECTS,
  answerMutation(UpdateHelpArticleDocument, () =>
    refusal({
      message: 'Another article or guide has a title that makes the same address',
      code: 'VALIDATION',
      fieldErrors: [
        {
          path: ['title'],
          message: 'Another article or guide has a title that makes the same address',
        },
      ],
    }),
  ),
];

const retitle = () => {
  const input = document.querySelector<HTMLInputElement>('input[name="title"]');
  if (input) setInputValue(input, 'Counting Testwort');
};

// The form is a dynamic import, so its first paint comes a moment after the story's: the steps wait for it.
const Frame = ({
  article,
  answers = [],
  steps = [],
}: {
  article?: HelpArticleFormValue;
  answers?: readonly RequestHandler[];
  steps?: readonly (() => void)[];
}): ReactElement => {
  useMockHandlers(answers);
  useSteps(steps, 900);
  const props = {
    guides: GUIDES,
    candidates: CANDIDATES,
    returnHref: '/keepers/help' as const,
  };
  return (
    <main className="page-frame">
      {article ? (
        <HelpArticleForm {...props} article={article} />
      ) : (
        <NewHelpArticleForm {...props} presetParentId="guide-2" />
      )}
    </main>
  );
};

const FORM_STATES: Record<string, ReactNode> = {
  'New Article': <Frame />,
  'Edit Article': <Frame article={ARTICLE} />,
  'Edit Guide': <Frame article={GUIDE} />,
  'Title Changed': <Frame article={ARTICLE} steps={[retitle]} />,
  'Save Refused': (
    <Frame
      article={ARTICLE}
      answers={SAME_ADDRESS}
      steps={[retitle, () => press('Save Article')]}
    />
  ),
};

export const States: Story = {
  args: { state: 'New Article' },
  argTypes: {
    state: { control: 'select', options: Object.keys(FORM_STATES), mapping: FORM_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
