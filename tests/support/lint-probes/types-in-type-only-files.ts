import type { ProbeSet } from '../types';

// The probes of tests/guards/lint-types-in-type-only-files.test.ts: a `type` or `interface` is declared in a
// type-only file, bar the exceptions of claude-docs/modules.md, "Where types live". Written and linted once by unit-global-setup.ts.

export const TYPES_RULE = 'sorrel(types-in-type-only-files)';

const SRC_DIR = 'src/lib/__lint-probe-types__';
const SCRIPTS_DIR = 'scripts/__lint-probe-types__';
const TESTS_DIR = 'tests/support/__lint-probe-types__';
const COMPONENT_DIR = 'src/components/__lint-probe-types__';
const REPOSITORY_DIR = 'src/db/repository/__lint-probe-types__';
const GENERATED_DIR = 'src/gql/__lint-probe-types__';

export const aliasProbe = `${SRC_DIR}/alias.ts`;
export const interfaceProbe = `${SRC_DIR}/interface.ts`;
export const exportedDefaultProbe = `${SRC_DIR}/default-interface.ts`;
export const scriptsProbe = `${SCRIPTS_DIR}/alias.ts`;
export const testsProbe = `${TESTS_DIR}/alias.ts`;
export const executorElsewhereProbe = `${SRC_DIR}/executor.ts`;
export const unrelatedTypeofProbe = `${SRC_DIR}/imported-typeof.ts`;

export const derivedProbe = `${COMPONENT_DIR}/derived.stories.tsx`;
export const brandProbe = `${SRC_DIR}/brand.ts`;
export const repositoryProbe = `${REPOSITORY_DIR}/pair.ts`;
export const typeOnlyProbe = `${SRC_DIR}/types.ts`;
export const nestedProbe = `${SRC_DIR}/nested.ts`;
export const destructuredProbe = `${SRC_DIR}/destructured.ts`;
export const generatedProbe = `${GENERATED_DIR}/graphql.ts`;

export const typesInTypeOnlyFiles: ProbeSet = {
  name: 'lint-types-in-type-only-files',
  probes: new Map([
    [aliasProbe, 'export const value = 1;\nexport type Row = { id: string };\n'],
    [
      interfaceProbe,
      'export const value = 1;\ninterface Row {\n  id: string;\n}\nexport default value;\n',
    ],
    [
      exportedDefaultProbe,
      'export const value = 1;\nexport default interface Row {\n  id: string;\n}\n',
    ],
    [scriptsProbe, 'export const value = 1;\nexport type Row = { id: string };\n'],
    [testsProbe, 'export const value = 1;\nexport type Row = { id: string };\n'],
    // The repository exception is these two names under src/db/repository/ only.
    [
      executorElsewhereProbe,
      "import { db } from '@/db/client';\nexport const value = 1;\nexport type Executor = typeof db;\n",
    ],
    // A `typeof` of an imported value is not a value of this file.
    [
      unrelatedTypeofProbe,
      "import { helper } from './helper';\nexport const value = 1;\nexport type Helper = typeof helper;\n",
    ],
    [
      derivedProbe,
      "import type { Meta, StoryObj } from '@storybook/nextjs-vite';\nconst meta = { title: 'Probe' } satisfies Meta;\nexport default meta;\ntype Story = StoryObj<typeof meta>;\nexport const Default: Story = {};\n",
    ],
    [
      brandProbe,
      'declare const brand: unique symbol;\nexport type Proof = { readonly [brand]: true };\nexport const mint = (): Proof => ({}) as Proof;\n',
    ],
    [
      repositoryProbe,
      "import { db } from '@/db/client';\ntype Executor = typeof db;\nexport type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];\nexport const value = 1 as unknown as Executor;\n",
    ],
    [
      typeOnlyProbe,
      "import type { Other } from './other';\nexport type Row = { id: string };\nexport interface Page { rows: Row[] }\nexport type { Other };\nexport type { Gone } from './gone';\ndeclare module 'probe-module' {\n  interface Merged { id: string }\n}\n",
    ],
    [
      nestedProbe,
      'export function build() {\n  type Inner = { id: string };\n  return {} as Inner;\n}\ndeclare global {\n  interface Window {\n    probe: true;\n  }\n}\n',
    ],
    // A value bound by a destructuring pattern is a value of this file: renamed, defaulted, rest and array elements too.
    [
      destructuredProbe,
      'const source = { plain: 1, original: 2, defaulted: 3, other: 4 };\nconst { plain, original: renamed, defaulted = 5, ...rest } = source;\nconst [first, , ...others] = [1, 2, 3];\nexport type Plain = typeof plain;\nexport type Renamed = typeof renamed;\nexport type Defaulted = typeof defaulted;\nexport type Rest = typeof rest;\nexport type First = typeof first;\nexport type Others = typeof others;\nexport default source;\n',
    ],
    [generatedProbe, 'export const value = 1;\nexport type Row = { id: string };\n'],
  ]),
  directories: [SRC_DIR, SCRIPTS_DIR, TESTS_DIR, COMPONENT_DIR, REPOSITORY_DIR, GENERATED_DIR],
  files: [],
};
