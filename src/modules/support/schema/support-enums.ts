// The topics a support request is about, written once: the pgEnum and the Zod schema are built from this list.
// It imports nothing, so browser code reaches it without the database library.

export const SUPPORT_REQUEST_ABOUTS = [
  'accessibility',
  'bug',
  'account',
  'compendium',
  'privacy',
  'feedback',
  'question',
] as const;
