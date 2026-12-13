export interface Navigation {
  /** The route's name, which `--grep` selects it by. */
  name: string;
  /** The coven steward, or the site keeper. */
  as: 'steward' | 'keeper';
  /** The page the link is clicked on. */
  from: (slug: string) => string;
  /** The link's address, matched on its path, or the coven switcher's Create Coven. */
  to: (slug: string) => string | RegExp | 'switcher';
  /** The title is content (an entry's or a spell's name), so only its position is compared. */
  dynamicTitle?: boolean;
  /** A control only the arrived page has, waited for before measuring, where a part loads its code without saying so. */
  arrivedControl?: string;
  /** Parts that stack under content that varies by item at phone width: only x and width are compared. */
  stackedParts?: string[];
  /** The account menu draws its links only once opened, so it is opened before the link is looked for. */
  inAccountMenu?: boolean;
  /** Static parts of this page alone, by name: the first shown match of each selector, and the dimensions compared. */
  parts?: Record<string, { selector: string; dimensions: Dimension[] }>;
}

export type Box = { x: number; y: number; w: number; h: number };

export type Dimension = keyof Box;

/** Every static part found, by name, in the skeleton or on the page, with the table's headings. */
export interface Layout {
  parts: Record<string, Box | null>;
  headings: string | null;
  /** The first list item is a card or a stacked row, whose height is static; a table row's wraps. */
  itemIsCard: boolean;
  /** The box the table scrolls sideways in, and whether its rows overrun it; cell contents set a nowrap row's width. */
  tableFrame: Box | null;
  tableScrolls: boolean;
}

/** An element's box and the border sides it draws, or whether a list item draws a marker. */
export interface Drawn {
  x: number;
  y: number;
  w: number;
  sides: string[];
  marker: boolean;
}
