export type File = { filename: string; additions: number; deletions: number };

// Playwright's JSON reporter: a file's outermost suite, one spec per test.
export type Spec = {
  title: string;
  ok: boolean;
  status: string;
  message?: string;
  tags?: string[];
};

// One code scanning alert, before it is written as the API returns it.
export type Alert = {
  ruleId: string;
  level?: string;
  message: string;
  file: string;
  line: number;
  endLine?: number;
  state?: 'open' | 'dismissed' | 'fixed';
};
