import { posix, relative, sep } from 'node:path';
import { rules as sweepRules, walk } from './source-sweeps.js';

// The architecture rules lint can carry, as oxlint JS-plugin rules loaded by `.oxlintrc.json`'s `jsPlugins`, so a breaking diff fails in the editor and in `npm run lint`
// and costs the test run nothing (claude-docs/testing/layer-ownership.md, "What a test may assert", rule 8).

/** The file being linted, repo-relative with forward slashes. */
const fileOf = (context) => relative(context.cwd, context.filename).split(sep).join('/');

/** Which modules each module may import: the graph is acyclic and this is it (claude-docs/modules.md). */
const ALLOWED = {
  identity: [],
  coven: ['identity'],
  vocabulary: ['identity', 'coven'],
  ingredients: ['identity', 'coven', 'vocabulary'],
  grimoire: ['identity', 'coven', 'vocabulary', 'ingredients'],
  support: ['identity'],
  documents: ['identity'],
  help: ['identity'],
};
const moduleOf = (path) => /^src\/modules\/([^/]+)\/?(.*)$/.exec(path);

/** The files `codegen.ts` writes whole on every run; its `client` preset mixes types and query values in them (claude-docs/modules.md, "Where types live"). */
const GENERATED = 'src/gql/';
const REPOSITORY = 'src/db/repository/';
const REPOSITORY_TYPES = new Set(['Executor', 'Transaction']);

/** The declaration an `export` or `export default` wraps, or the statement itself. */
const unwrap = (statement) =>
  (statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration') &&
  statement.declaration
    ? statement.declaration
    : statement;
const isTypeDeclaration = (node) =>
  node.type === 'TSTypeAliasDeclaration' || node.type === 'TSInterfaceDeclaration';

/** A type-only file: every top-level statement is an import, a type, a `declare` or an `export type` re-export. */
const isTypeOnlyFile = (body) =>
  body.every((statement) => {
    if (statement.type === 'ImportDeclaration') return true;
    if (statement.type === 'ExportNamedDeclaration' && !statement.declaration) {
      return statement.exportKind === 'type';
    }
    const node = unwrap(statement);
    return isTypeDeclaration(node) || node.declare === true || node.type === 'TSDeclareFunction';
  });

/** The names the top-level statements declare as values, and those among them declared `unique symbol`. */
// Every name a binding pattern introduces: through object and array patterns, renamed properties, defaults and rest elements.
function* boundNames(pattern) {
  if (!pattern) return;
  if (pattern.type === 'Identifier') yield pattern;
  else if (pattern.type === 'ObjectPattern') {
    for (const property of pattern.properties) {
      yield* boundNames(property.type === 'RestElement' ? property.argument : property.value);
    }
  } else if (pattern.type === 'ArrayPattern') {
    for (const element of pattern.elements) yield* boundNames(element);
  } else if (pattern.type === 'RestElement') yield* boundNames(pattern.argument);
  else if (pattern.type === 'AssignmentPattern') yield* boundNames(pattern.left);
}

function topLevelValues(body) {
  const values = new Set();
  const symbols = new Set();
  for (const statement of body) {
    const node = unwrap(statement);
    if (node.type === 'VariableDeclaration') {
      for (const { id } of node.declarations) {
        for (const name of boundNames(id)) values.add(name.name);
        const annotation = id.typeAnnotation?.typeAnnotation;
        if (
          id.type === 'Identifier' &&
          annotation?.type === 'TSTypeOperator' &&
          annotation.operator === 'unique'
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

export default {
  meta: { name: 'sorrel' },
  rules: {
    ...sweepRules,
    // claude-docs/modules.md, "Where types live": a `type` or `interface` is declared in a type-only file. The exceptions are a type derived from a value
    // of the same file, a `unique symbol` brand, and the repository's `Executor` and `Transaction`; only top-level declarations count.
    'types-in-type-only-files': {
      create: (context) => {
        const file = fileOf(context);
        // A declaration file (`x.d.mts`) holds only declarations, so it is a type-only file whatever its keywords.
        if (
          !/^(?:src|scripts|tests)\//.test(file) ||
          file.startsWith(GENERATED) ||
          /\.d\.[cm]?ts$/.test(file)
        )
          return {};
        return {
          Program(program) {
            if (isTypeOnlyFile(program.body)) return;
            const { values, symbols } = topLevelValues(program.body);
            for (const statement of program.body) {
              const node = unwrap(statement);
              if (!isTypeDeclaration(node)) continue;
              let derived = false;
              let branded = false;
              for (const inner of walk(node)) {
                if (inner.type === 'Identifier' && symbols.has(inner.name)) branded = true;
                if (inner.type === 'TSTypeQuery') {
                  let name = inner.exprName;
                  while (name.type === 'TSQualifiedName') name = name.left;
                  if (name.type === 'Identifier' && values.has(name.name)) derived = true;
                }
              }
              const repository = file.startsWith(REPOSITORY) && REPOSITORY_TYPES.has(node.id.name);
              if (derived || branded || repository) continue;
              context.report({
                node,
                message: `Type ${node.id.name} is declared in a code file; move it to the types.ts beside its users (claude-docs/modules.md, "Where types live")`,
              });
            }
          },
        };
      },
    },
    // CLAUDE.md rule 1: no third access path. A directive, not an import, so
    // `no-restricted-imports` cannot see it.
    'no-use-server': {
      create: (context) => ({
        ExpressionStatement(node) {
          if (node.directive === 'use server') {
            context.report({ node, message: 'No server actions (CLAUDE.md rule 1)' });
          }
        },
      }),
    },
    // CLAUDE.md rule 2: `server-only` turns a client bundle reaching a service
    // into a `next build` error, so every service file carries it.
    'service-server-only': {
      create: (context) => ({
        Program(program) {
          if (!/^src\/modules\/[^/]+\/services\//.test(fileOf(context))) return;
          const marked = program.body.some(
            (statement) =>
              statement.type === 'ImportDeclaration' && statement.source.value === 'server-only',
          );
          if (!marked) {
            context.report({ node: program, message: "A service opens with import 'server-only'" });
          }
        },
      }),
    },
    // CLAUDE.md rule 1: a route handler is a file, so only its path can be checked.
    // The exemptions are the public files that take no session and serve only what
    // the public compendium already shows, the deleted entries' slugs and the IndexNow key among them, as robots.ts and sitemap.ts do (claude-docs/seo/ai-discovery.md),
    // and the daily cron routes, which carry no application data and only start a job.
    'route-allowlist': {
      create: (context) => ({
        Program(program) {
          const file = fileOf(context);
          if (
            /^src\/app\/.*\/route\.(?:[jt]sx?|mjs)$/.test(file) &&
            !/^src\/app\/api\/(?:graphql|auth\/\[\.\.\.all\])\/route\./.test(file) &&
            !/^src\/app\/(?:llms\.txt|\.well-known\/(?:ai-catalog|ard)\.json)\/route\./.test(
              file,
            ) &&
            file !== 'src/app/api/compendium/deleted-slugs/route.ts' &&
            file !== 'src/app/indexnow-key.txt/route.ts' &&
            !file.startsWith('src/app/api/cron/support-retention/route.') &&
            !file.startsWith('src/app/api/cron/provisional-cleanup/route.') &&
            !file.startsWith('src/app/api/cron/document-mailing/route.')
          ) {
            context.report({
              node: program,
              message: 'Only /api/graphql and /api/auth/* may be route handlers',
            });
          }
        },
      }),
    },
    // CLAUDE.md rule 8: the Relay plugin's `t.connection` is called inside the pagination helper alone.
    'pagination-helper': {
      create: (context) => ({
        CallExpression(node) {
          if (
            node.callee.type === 'MemberExpression' &&
            node.callee.property.name === 'connection' &&
            fileOf(context) !== 'src/graphql/pagination.ts'
          ) {
            context.report({ node, message: 'Lists paginate through t.pagedConnection (M3.6)' });
          }
        },
      }),
    },
    // claude-docs/modules.md, "The boundary": the relative spellings a path
    // glob cannot judge. A module is reached through its index, `schema/` or
    // `validation/`, only along an edge ALLOWED names, and never reaches up
    // into the app; the repository through its index alone.
    'module-boundaries': {
      create: (context) => {
        const from = fileOf(context);
        if (!from.startsWith('src/')) return {};
        const check = (node) => {
          const specifier = node.source?.value;
          if (typeof specifier !== 'string') return;
          const to = specifier.startsWith('@/')
            ? `src/${specifier.slice(2)}`
            : specifier.startsWith('.')
              ? posix.join(posix.dirname(from), specifier)
              : null;
          if (!to) return;
          const [source, target] = [moduleOf(from), moduleOf(to)];
          let message;
          if (source && /^src\/(?:app|components|emails|proxy)(?:[/.]|$)/.test(to)) {
            message = 'A module never imports the app, components, emails or the proxy above it';
          } else if (
            to.startsWith('src/db/repository/') &&
            !from.startsWith('src/db/repository/') &&
            !/^src\/db\/repository\/index(?:\.ts)?$/.test(to)
          ) {
            message = 'Import the repository through its index (`@/db/repository`)';
          } else if (target && source?.[1] !== target[1]) {
            if (!/^(?:index(?:\.tsx?)?|schema\/.*|validation\/.*)?$/.test(target[2])) {
              message = `Reach ${target[1]} through its index, schema/ or validation/ files`;
            } else if (source && !ALLOWED[source[1]]?.includes(target[1])) {
              message = `${source[1]} may not import ${target[1]}: the module graph is acyclic`;
            }
          }
          if (message) context.report({ node, message });
        };
        return {
          ImportDeclaration: check,
          ExportNamedDeclaration: check,
          ExportAllDeclaration: check,
          ImportExpression: check,
        };
      },
    },
  },
};
