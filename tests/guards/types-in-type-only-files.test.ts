import { parse } from '@babel/parser';
import type * as t from '@babel/types';
import { describe, expect, it } from 'vitest';
import { readSource, sourceFiles } from '../support/repo-scan';

// A code file reads as behaviour, so every `type` and `interface` lives in a type-only file
// (claude-docs/modules.md, "Where types live"). The three exceptions are expressed by rule, not by file.
// The parser is Babel's: the installed `typescript` 7 is the native compiler and has no classic parsing API.

const REPOSITORY_FOLDER = 'src/db/repository/';
const REPOSITORY_TYPES = new Set(['Executor', 'Transaction']);

type Offender = { line: number; name: string };
type TypeDeclaration = t.TSTypeAliasDeclaration | t.TSInterfaceDeclaration;

/** The declaration an `export` or `export default` wraps, or the statement itself. */
function unwrap(statement: t.Statement): t.Node {
  if (
    (statement.type === 'ExportNamedDeclaration' ||
      statement.type === 'ExportDefaultDeclaration') &&
    statement.declaration
  ) {
    return statement.declaration;
  }
  return statement;
}

const isTypeDeclaration = (node: t.Node): node is TypeDeclaration =>
  node.type === 'TSTypeAliasDeclaration' || node.type === 'TSInterfaceDeclaration';

/** A type-only file: every top-level statement is an import, a type, a `declare` or an `export type` re-export. */
function isTypeOnlyFile(body: t.Statement[]): boolean {
  return body.every((statement) => {
    if (statement.type === 'ImportDeclaration') return true;
    if (statement.type === 'ExportNamedDeclaration' && !statement.declaration) {
      return statement.exportKind === 'type';
    }
    const node = unwrap(statement);
    return (
      isTypeDeclaration(node) ||
      (node as { declare?: boolean }).declare === true ||
      node.type === 'TSDeclareFunction'
    );
  });
}

/** The names the top-level statements declare as values, and those among them declared as a `unique symbol`. */
function topLevelValues(body: t.Statement[]): { values: Set<string>; symbols: Set<string> } {
  const values = new Set<string>();
  const symbols = new Set<string>();
  for (const statement of body) {
    const node = unwrap(statement);
    if (node.type === 'VariableDeclaration') {
      for (const { id } of node.declarations) {
        if (id.type !== 'Identifier') continue;
        values.add(id.name);
        const annotation = id.typeAnnotation;
        if (
          annotation?.type === 'TSTypeAnnotation' &&
          annotation.typeAnnotation.type === 'TSTypeOperator' &&
          annotation.typeAnnotation.operator === 'unique'
        ) {
          symbols.add(id.name);
        }
      }
    } else if (
      (node.type === 'FunctionDeclaration' ||
        node.type === 'ClassDeclaration' ||
        node.type === 'TSEnumDeclaration') &&
      node.id
    ) {
      values.add(node.id.name);
    }
  }
  return { values, symbols };
}

/** The roots of each `typeof X.y` and every bare identifier a type declaration mentions. */
function mentions(root: t.Node): { typeofRoots: Set<string>; identifiers: Set<string> } {
  const typeofRoots = new Set<string>();
  const identifiers = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (value === null || typeof value !== 'object' || !('type' in value)) return;
    const node = value as t.Node;
    if (node.type === 'Identifier') identifiers.add(node.name);
    if (node.type === 'TSTypeQuery') {
      let name: t.Node = node.exprName;
      while (name.type === 'TSQualifiedName') name = name.left;
      if (name.type === 'Identifier') typeofRoots.add(name.name);
    }
    for (const [key, child] of Object.entries(node)) {
      if (key !== 'loc' && key !== 'leadingComments' && key !== 'trailingComments') visit(child);
    }
  };
  visit(root);
  return { typeofRoots, identifiers };
}

/** The top-level types of a code file that "Where types live" does not except. */
export function offendersIn(file: string, text: string): Offender[] {
  const { body } = parse(text, {
    sourceType: 'module',
    plugins: file.endsWith('x') ? ['typescript', 'jsx'] : ['typescript'],
  }).program;
  if (isTypeOnlyFile(body)) return [];
  const { values, symbols } = topLevelValues(body);
  const offenders: Offender[] = [];
  for (const statement of body) {
    const node = unwrap(statement);
    if (!isTypeDeclaration(node)) continue;
    const { typeofRoots, identifiers } = mentions(node);
    const derived = [...typeofRoots].some((root) => values.has(root));
    const brand = [...identifiers].some((id) => symbols.has(id));
    const repository = file.startsWith(REPOSITORY_FOLDER) && REPOSITORY_TYPES.has(node.id.name);
    if (derived || brand || repository) continue;
    offenders.push({ line: statement.loc!.start.line, name: node.id.name });
  }
  return offenders;
}

describe('where types live', () => {
  it('excepts a type derived from a value declared in the same file, a branded proof, and the repository pair', () => {
    const story = `import type { Meta, StoryObj } from '@storybook/react';\nconst meta = {} satisfies Meta;\nexport default meta;\ntype Story = StoryObj<typeof meta>;\n`;
    const proof = `declare const brand: unique symbol;\nexport type Membership = { readonly [brand]: true };\n`;
    const pair = `import { db } from './client';\ntype Executor = typeof db;\nexport type Transaction = Parameters<typeof db.transaction>[0];\n`;
    expect(offendersIn('src/components/X/X.stories.tsx', story)).toEqual([]);
    expect(
      offendersIn('src/modules/coven/services/membership.ts', proof + 'export const f = 1;\n'),
    ).toEqual([]);
    expect(offendersIn('src/db/repository/select.ts', pair + 'export const f = 1;\n')).toEqual([]);
  });

  it('flags a type or interface in a code file, but not in a type-only file or inside a function', () => {
    const code = `export const f = 1;\nexport type A = { a: string };\ninterface B { b: number }\nfunction g() { type Inner = string; return 1 as unknown as Inner; }\ndeclare global { interface Window { w: 1 } }\n`;
    expect(offendersIn('src/lib/x.ts', code)).toEqual([
      { line: 2, name: 'A' },
      { line: 3, name: 'B' },
    ]);
    expect(
      offendersIn(
        'src/lib/types.ts',
        `import type { Y } from './y';\nexport type A = Y;\nexport type { Z } from './z';\ndeclare module 'm' {}\n`,
      ),
    ).toEqual([]);
    // The repository exception is for those two names in that folder only.
    expect(
      offendersIn(
        'src/lib/x.ts',
        `import { db } from './c';\nexport const f = 1;\ntype Executor = typeof db;\n`,
      ),
    ).toHaveLength(1);
  });

  it('declares no type or interface in a code file under src/', () => {
    const files = sourceFiles({ under: 'src/' });
    // Precondition: the scan read the source tree.
    expect(files.length).toBeGreaterThan(500);
    const failures = files.flatMap((file) =>
      offendersIn(file, readSource(file)).map(
        ({ line, name }) =>
          `${file}:${line} declares type ${name}; move it to the types.ts beside its users (claude-docs/modules.md, "Where types live").`,
      ),
    );
    expect(failures).toEqual([]);
  });
});
