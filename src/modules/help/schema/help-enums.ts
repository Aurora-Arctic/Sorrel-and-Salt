// The help article's closed sets, written once: the pgEnums and the Zod schemas are built from these lists.
// It imports nothing, so browser code reaches it without the database library.

export const HELP_ARTICLE_KINDS = ['faq', 'article', 'guide', 'term'] as const;

// Who may read a row: anyone, site keepers and curators, or site keepers alone.
export const HELP_AUDIENCES = ['public', 'staff', 'keeper'] as const;
