export type File = { filename: string; additions: number; deletions: number };

// Playwright's JSON reporter: a file's outermost suite, one spec per test.
export type Spec = {
  title: string;
  ok: boolean;
  status: string;
  message?: string;
  tags?: string[];
};

// One CodeQL result, before it is written as SARIF.
export type Alert = {
  ruleId: string;
  level?: string;
  message: string;
  file: string;
  line: number;
  suppressed?: boolean;
};
