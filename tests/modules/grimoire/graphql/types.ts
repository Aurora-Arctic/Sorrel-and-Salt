export type SpellNode = {
  id: string;
  title: string | null;
  status: string;
  visibility: string;
  revision: number;
  jarDescription: string | null;
  steps: {
    position: number;
    body: string | null;
    name: string | null;
    form: string | null;
    ingredient: { id: string } | null;
    variant: { form: string } | null;
  }[];
};
