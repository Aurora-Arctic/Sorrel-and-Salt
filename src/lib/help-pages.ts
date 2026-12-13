import { stripMarks } from './help-marks';
import { helpPath } from './help-paths';
import type { HelpAddressed } from './types';
import type { GuideLink } from './types';

/** A public page reads at most this many rows of a list; the help centre is a few dozen pages. */
export const HELP_PAGE_LIMIT = 200;

/** The help front page's lede, which its skeleton draws too. */
export const HELP_LEDE =
  'Every craft has its questions: here are guides, common answers, and a glossary for Sorrel & Salt.';

/** The glossary's card among the guides, which its skeleton draws too: reference, not a guide, but described like one. */
export const HELP_GLOSSARY_CARD = {
  kind: 'Reference',
  title: 'Glossary',
  summary: 'The words Sorrel & Salt uses, and what each one means.',
  href: '/help/glossary',
};

/** The link a list draws for a row: its title and summary at its address. */
export function linkTo(row: HelpAddressed & { title: string; summary: string | null }) {
  return {
    title: row.title,
    summary: row.summary === null ? null : stripMarks(row.summary),
    href: helpPath(row),
  };
}

/** The pages either side of `href` in its guide, which runs from the guide itself through its sub pages in the order given; a guide with no sub pages has neither. */
export function guideSteps(
  guide: GuideLink,
  pages: readonly GuideLink[],
  href: string,
): { previous?: GuideLink; next?: GuideLink } {
  const sequence = pages.length > 0 ? [guide, ...pages] : [];
  const at = sequence.findIndex((page) => page.href === href);
  if (at < 0) return {};
  const steps: { previous?: GuideLink; next?: GuideLink } = {};
  const previous = sequence[at - 1];
  const next = sequence[at + 1];
  if (previous) steps.previous = { title: previous.title, href: previous.href };
  if (next) steps.next = { title: next.title, href: next.href };
  return steps;
}
