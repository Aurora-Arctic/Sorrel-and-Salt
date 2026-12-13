import type { ReactElement } from 'react';

// The heading breaks after "Step" so it reads as two even lines in the narrow card; the tab title (`head.ts`) stays one line.
export const SecondFactorTitle = (): ReactElement => (
  <>
    Add A Second Step <br />
    To Sign In
  </>
);
