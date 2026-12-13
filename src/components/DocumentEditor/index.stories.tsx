import type { Meta } from '@storybook/nextjs-vite';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import {
  DiscardDocumentDraftDocument,
  PublishDocumentDraftDocument,
  SaveDocumentDraftDocument,
} from '@/gql/graphql';
import {
  answerMutation,
  hangOperation,
  refusal,
  useMockHandlers,
} from '../../../.storybook/mock-api';
import { press, pressLast, useSteps } from '../../../.storybook/press';
import DocumentEditor from '.';
import type { DocumentEditorProps } from './types';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Admin / Document Editor',
} satisfies Meta;
export default meta;

const PUBLISHED = 'The first paragraph of the Testwort policy.\n\nThe second paragraph.';
const DRAFT = 'The first paragraph of the Testwort policy, with a change.\n\nThe second paragraph.';

const PUBLISHED_ONLY: DocumentEditorProps = {
  documentId: 'document-1',
  documentKey: 'privacy',
  title: 'Testwort Policy',
  lede: 'How the site treats what it holds.',
  publishedTitle: 'Testwort Policy',
  publishedLede: 'How the site treats what it holds.',
  body: PUBLISHED,
  publishedBody: PUBLISHED,
  revision: null,
  nextNumber: 4,
};
const WITH_DRAFT: DocumentEditorProps = { ...PUBLISHED_ONLY, body: DRAFT, revision: 3 };
const TERMS_DRAFT: DocumentEditorProps = {
  ...WITH_DRAFT,
  documentKey: 'terms',
  title: 'Terms of Use',
};
const DISCLAIMER_DRAFT: DocumentEditorProps = {
  ...WITH_DRAFT,
  documentKey: 'disclaimer',
  title: 'Disclaimer',
};

const ANSWERED: readonly RequestHandler[] = [
  answerMutation(PublishDocumentDraftDocument, () => ({ publishDocumentDraft: { number: 4 } })),
  answerMutation(DiscardDocumentDraftDocument, () => ({ discardDocumentDraft: 'document-1' })),
  answerMutation(SaveDocumentDraftDocument, ({ variables }) => ({
    saveDocumentDraft: {
      id: variables.documentId,
      revision: (variables.expectedRevision ?? 0) + 1,
    },
  })),
];
const PUBLISH_REFUSED: readonly RequestHandler[] = [
  answerMutation(PublishDocumentDraftDocument, () =>
    refusal({
      message: 'Someone else saved this draft after you opened it.',
      code: 'STALE_WRITE',
      currentRevision: 4,
    }),
  ),
];
const PUBLISH_WAITING: readonly RequestHandler[] = [
  hangOperation('mutation', PublishDocumentDraftDocument),
];
const RESTORE_WAITING: readonly RequestHandler[] = [
  hangOperation('mutation', DiscardDocumentDraftDocument),
];

// The editor loads its code on first use and its Publish and Restore buttons stay disabled until it has; a press waits that long.
const GAP = 2000;

const Driven = ({
  props,
  answers = ANSWERED,
  steps = [],
}: {
  props: DocumentEditorProps;
  answers?: readonly RequestHandler[];
  steps?: readonly (() => void)[];
}): ReactElement => {
  useMockHandlers(answers);
  useSteps(steps, GAP);
  return (
    <main className="page-frame">
      <DocumentEditor {...props} />
    </main>
  );
};

const openPublish = () => press('Publish');
const confirmPublish = () => pressLast('Publish');
const openRestore = () => press('Restore Published Version');
const confirmRestore = () => pressLast('Restore Published Version');

const EDITOR_STATES: Record<string, ReactNode> = {
  'Published Text': <Driven props={PUBLISHED_ONLY} />,
  'Draft Saved': <Driven props={WITH_DRAFT} />,
  'Publish Question For Terms': <Driven props={TERMS_DRAFT} steps={[openPublish]} />,
  'Publish Question For The Disclaimer': <Driven props={DISCLAIMER_DRAFT} steps={[openPublish]} />,
  'Publish Question For Other Documents': <Driven props={WITH_DRAFT} steps={[openPublish]} />,
  Publishing: (
    <Driven props={WITH_DRAFT} answers={PUBLISH_WAITING} steps={[openPublish, confirmPublish]} />
  ),
  Published: <Driven props={WITH_DRAFT} steps={[openPublish, confirmPublish]} />,
  'Publish Refused': (
    <Driven props={WITH_DRAFT} answers={PUBLISH_REFUSED} steps={[openPublish, confirmPublish]} />
  ),
  'Restore Question': <Driven props={WITH_DRAFT} steps={[openRestore]} />,
  Restoring: (
    <Driven props={WITH_DRAFT} answers={RESTORE_WAITING} steps={[openRestore, confirmRestore]} />
  ),
  Restored: <Driven props={WITH_DRAFT} steps={[openRestore, confirmRestore]} />,
};

export const States: Story = {
  args: { state: 'Published Text' },
  argTypes: {
    state: { control: 'select', options: Object.keys(EDITOR_STATES), mapping: EDITOR_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
