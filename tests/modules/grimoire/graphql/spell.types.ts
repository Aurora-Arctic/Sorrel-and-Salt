export type SpellNode = {
  id: string;
  title: string | null;
  categories: { name: string }[];
  derivedCategories: { name: string }[];
  categoryGaps: {
    intendedNotPresent: { name: string }[];
    presentNotIntended: { name: string }[];
  };
  steps: {
    position: number;
    body: string | null;
    name: string | null;
    form: string | null;
    quantity: number | null;
    unit: string | null;
    ingredient: { id: string } | null;
    variant: { form: string } | null;
  }[];
};

export type Page = {
  grimoire: {
    edges: { node: SpellNode }[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
};
