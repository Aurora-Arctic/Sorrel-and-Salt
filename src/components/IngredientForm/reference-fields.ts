import { rawValidator } from '../../lib/typed-resolver';
import { type Resolver } from 'react-hook-form';
import { REFERENCE_KINDS, type ReferenceKind } from '@/modules/ingredients/schema/ingredient-enums';
import { ReferenceInput } from '@/modules/ingredients/validation/reference';
import type { ReferenceQuery } from '../../gql/graphql';
import type {
  ReferenceFieldName,
  ReferenceFieldSpec,
  ReferenceFormValues,
  ReferenceSendInput,
} from './types';

export const EMPTY_REFERENCE: ReferenceFormValues = {
  kind: '',
  title: '',
  authors: '',
  container: '',
  contributors: '',
  edition: '',
  volume: '',
  issue: '',
  series: '',
  place: '',
  publisher: '',
  published: '',
  pages: '',
  host: '',
  url: '',
  modified: '',
  accessed: '',
  note: '',
  scholarly: false,
};

/** The kinds as a reader would name them, in the enum's order. */
const KIND_LABELS: Record<ReferenceKind, string> = {
  book: 'Book',
  chapter: 'Chapter in a Book',
  article: 'Journal Article',
  entry: 'Reference-Work Entry',
  web_page: 'Web Page',
};

export const KIND_OPTIONS = REFERENCE_KINDS.map((kind) => ({
  value: kind,
  label: KIND_LABELS[kind],
}));

// No field carries a hint: how to cite is one How to Cite tip at the panel's head, and a placeholder is
// only a short sample (claude-docs/components/info-tip.md, claude-docs/components/ingredient-form.md).
const title = (label: string): ReferenceFieldSpec => ({
  name: 'title',
  label,
  required: true,
  placeholder: 'Add a Title',
});
const container = (label: string, required: boolean, placeholder: string): ReferenceFieldSpec => ({
  name: 'container',
  label,
  required,
  placeholder,
});
const AUTHORS: ReferenceFieldSpec = {
  name: 'authors',
  label: 'Authors',
  placeholder: 'Shelley, Mary',
};
const CONTRIBUTORS: ReferenceFieldSpec = {
  name: 'contributors',
  label: 'Contributors',
  placeholder: 'Add Contributors',
};
const EDITION: ReferenceFieldSpec = {
  name: 'edition',
  label: 'Edition',
  placeholder: '2nd ed.',
};
const VOLUMES: ReferenceFieldSpec = {
  name: 'volume',
  label: 'Volume',
  placeholder: 'Vol. 2',
};
const SERIES: ReferenceFieldSpec = {
  name: 'series',
  label: 'Series',
  placeholder: 'Add a Series',
};
const PLACE: ReferenceFieldSpec = {
  name: 'place',
  label: 'Place',
  placeholder: 'London',
};
const PUBLISHER: ReferenceFieldSpec = {
  name: 'publisher',
  label: 'Publisher',
  placeholder: 'Add a Publisher',
};
const published = (required = false): ReferenceFieldSpec => ({
  name: 'published',
  label: 'Published',
  required,
  placeholder: '1985',
});
const PAGES: ReferenceFieldSpec = {
  name: 'pages',
  label: 'Pages',
  placeholder: '112–30',
};
const HOST: ReferenceFieldSpec = {
  name: 'host',
  label: 'Read Through',
  placeholder: 'Perseus',
};
const url = (required = false): ReferenceFieldSpec => ({
  name: 'url',
  label: 'Address',
  required,
  placeholder: 'https://',
  type: 'url',
  inputMode: 'url',
});
const MODIFIED: ReferenceFieldSpec = { name: 'modified', label: 'Last Modified', type: 'date' };
const accessed = (required = false): ReferenceFieldSpec => ({
  name: 'accessed',
  label: 'Accessed',
  required,
  type: 'date',
});
const NOTE: ReferenceFieldSpec = {
  name: 'note',
  label: 'Note',
  placeholder: 'Add a Note',
};

const ONLINE = [HOST, url(), MODIFIED, accessed(), NOTE];

/**
 * Each kind's fields, in the order the citation prints them: what
 * `renderCitation` reads for it (`src/lib/citation.ts`), so the panel offers
 * nothing the citation would drop, and requires what the schema refuses.
 */
export const FIELDS_OF: Record<ReferenceKind, readonly ReferenceFieldSpec[]> = {
  book: [
    title('Title'),
    AUTHORS,
    CONTRIBUTORS,
    EDITION,
    VOLUMES,
    SERIES,
    PLACE,
    PUBLISHER,
    published(true),
    ...ONLINE,
  ],
  chapter: [
    title('Chapter Title'),
    container('Book', true, 'Name the book'),
    AUTHORS,
    CONTRIBUTORS,
    PAGES,
    EDITION,
    VOLUMES,
    SERIES,
    PLACE,
    PUBLISHER,
    published(),
    ...ONLINE,
  ],
  article: [
    title('Article Title'),
    container('Journal', true, 'Name the journal'),
    AUTHORS,
    { name: 'volume', label: 'Volume', placeholder: 'Add a Volume' },
    { name: 'issue', label: 'Issue', placeholder: 'Add an Issue' },
    published(),
    PAGES,
    ...ONLINE,
  ],
  entry: [
    title('Entry'),
    container('Reference Work', true, 'Name the work'),
    AUTHORS,
    EDITION,
    CONTRIBUTORS,
    PLACE,
    PUBLISHER,
    published(),
    ...ONLINE,
  ],
  web_page: [
    title('Page Title'),
    container('Site', false, 'Name the site'),
    AUTHORS,
    PUBLISHER,
    published(),
    MODIFIED,
    url(true),
    accessed(true),
    NOTE,
  ],
};

export const FIELD_NAMES = Object.keys(EMPTY_REFERENCE).filter(
  (name): name is ReferenceFieldName => name !== 'kind' && name !== 'scholarly',
);

export const shownFor = (kind: ReferenceKind | ''): ReadonlySet<ReferenceFieldName> =>
  new Set(kind === '' ? ['title'] : FIELDS_OF[kind].map(({ name }) => name));

/**
 * The values as the mutation takes them: the chosen kind's fields as typed and every other field
 * null; a blank day goes as null, since `LocalDate` takes no empty text.
 */
function toReferenceInput(values: ReferenceFormValues): ReferenceSendInput {
  const shown = shownFor(values.kind);
  const input: Record<string, string | null> = {};
  for (const name of FIELD_NAMES) {
    const blankDay = (name === 'modified' || name === 'accessed') && values[name] === '';
    input[name] = shown.has(name) && !blankDay ? values[name] : null;
  }
  return {
    ...input,
    kind: values.kind as ReferenceKind,
    title: values.title,
    scholarly: values.scholarly,
  };
}

export function referenceValuesOf(source: ReferenceQuery['reference']): ReferenceFormValues {
  const values: ReferenceFormValues = {
    ...EMPTY_REFERENCE,
    kind: source.kind,
    scholarly: source.scholarly,
  };
  for (const name of FIELD_NAMES) values[name] = source[name] ?? '';
  return values;
}

const validate = rawValidator<ReferenceFormValues, ReferenceSendInput>(ReferenceInput);

export const referenceResolver: Resolver<ReferenceFormValues, unknown, ReferenceSendInput> = (
  values,
  context,
  options,
) => validate(toReferenceInput(values), context, options);
