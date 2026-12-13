// The shared size caps on what a GraphQL input may carry, in a file with no database import so a form in the browser can show them too.

/** The cap on a text field that names no smaller one. */
export const TEXT_MAX_LENGTH = 5000;
/** The cap on a name or a title. */
export const TITLE_MAX_LENGTH = 200;
/** The cap on one entry of a list of short texts: a folk name, a colour, a sign, a body, another name. */
export const LIST_ITEM_MAX_LENGTH = 100;
/** The cap on the entries of a list of short texts. */
export const TEXT_LIST_LIMIT = 50;
/** The cap on the categories assigned to one ingredient, form, or spell. */
export const CATEGORY_ID_LIMIT = 60;
/** The cap on a search text, its quoted phrases and `-` exclusions included. */
export const SEARCH_TEXT_MAX_LENGTH = 200;
