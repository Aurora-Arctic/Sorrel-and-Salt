## Protections

`src/graphql/armor.ts`'s `protections({ production })` is the route's Yoga
`plugins`. It limits what a client can ask for, because a GraphQL client
composes its own queries. Without limits, one request can cost as much compute as the
client likes, and an anonymous client can map the whole schema. How many
requests one client address may send is a separate limit, set out in
[`rate-limiting.md`](../auth/rate-limiting.md#the-apps-own-per-client-limits).

**Everywhere, local development included:**

| Limit      | Value | Enforced by                 | Refusal message                                                 |
| ---------- | ----- | --------------------------- | --------------------------------------------------------------- |
| Depth      | 7     | graphql-armor               | `Syntax Error: Query depth limit of 7 exceeded, found 8.`       |
| Cost       | 5000  | `@pothos/plugin-complexity` | `Query exceeds maximum complexity (complexity: <n>, max: 5000)` |
| Aliases    | 15    | graphql-armor               | graphql-armor's default                                         |
| Directives | 50    | graphql-armor               | graphql-armor's default                                         |
| Tokens     | 1000  | graphql-armor               | graphql-armor's default                                         |

Depth, aliases, directives and tokens come from `@escape.tech/graphql-armor`'s
`EnvelopArmorPlugin`, and are checked at validation, so a refusal is a
validation error and `data` is absent. Depth counts field levels, so `{ ok }`
is 1, and is pinned in the file although 7 is not the package default.
Introspection queries (`__schema`) do not count towards it.

**A fragment spread counts as a level of its own.** armor's `flattenFragments`
is off, its default, so `steps { ...Step }` puts the fragment's fields two levels
deeper than writing them out beneath `steps` would. The type checker cannot see this: M10.15's save
mutations spread a step fragment whose deepest field sat 8 levels down, and
every save was refused. `tests/guards/document-depth.test.ts` sends each
operation codegen typed through these protections over the committed SDL, so a
browser document past the limit fails in the diff that writes it. Keep the
limit, and write a deep selection out instead of spreading it.

**Cost belongs to the complexity plugin, not to armor.** armor's own cost
check is off (`costLimit: { enabled: false }`). It runs at validation, before
variables are bound, so it multiplied a subtree by a _literal_ `first` only:
`children(first: $n)` was priced at one row whatever `$n` held, and an unsized
connection at one row rather than the 25 it returns. It also refused a literal
`first: 1000`, which the server clamps to 100 and should answer. The
complexity plugin prices a query just before its first root resolver runs,
with variables bound, and `MAX_COST` in `src/graphql/builder.ts` is its limit:

- Every field costs 1. A field with a selection adds that selection's cost
  times a multiplier, which is 1 for an object and 10 for a bare list.
- **A connection's multiplier is the page it will fetch**, `pageSize(args)`
  from `src/lib/pagination.ts`: 25 unsized, and never more than 100, whether
  `first` is a literal, a variable, or past the maximum. It is set once, on
  every connection, through the Relay plugin's
  `defaultConnectionFieldOptions`. `edges` is given a multiplier of 1, so a
  page is not priced twice.
- So two nested pages of 10 cost 331 and are answered, two nested default
  pages (25) cost 1951 and are answered, and two nested pages of 100 cost
  30 301 and are refused, however `first` was written.
- A refusal is thrown from the root field before it resolves, so it is an
  execution error: the response carries `data: null` and no resolver ran.

**Off wherever `NODE_ENV=production`:**

- **Introspection.** `@graphql-yoga/plugin-disable-introspection` refuses
  `__schema` and `__type` at validation, one error per introspection field.
  `__typename` still works, because clients rely on it.
- **Field suggestions.** graphql-js answers a misspelt field with
  `Did you mean "ok"?`. That is a way to find field names by guessing. armor
  removes that clause and leaves the rest of the error, so `{ ko }` is still
  refused as `Cannot query field "ko" on type "Query".`

`NODE_ENV` is the same signal the IDE uses. Every deploy, including staging and
each hotfix preview, runs at `production`, so staging gets the real
protections without any configuration of its own. **A local production build
(`npm run build && npm run start`, and so every e2e run) also has
introspection and suggestions off.** That is correct, because it is the build
that ships, but it can be surprising: Altair's docs pane is empty there, and a
typo gets no hint. Use `npm run dev` for either.

The tests: `tests/app/api/graphql/armor.test.ts` drives the real route over a
throwaway schema that nests without limit and pages without running out of
rows. The real schema is one field deep, so no query against it can reach a
depth or cost limit. It runs depth and cost at `production` only, since
neither limit reads the environment, each next to the same query shape just
inside the limit, to show that the refusal comes from the limit, and prices a
variable `first` the same as a literal one. `tests/graphql/pagination.test.ts`
pins the pricing itself. That production answers no introspection and suggests no field, and serves no
IDE, is `tests/e2e/graphql.spec.ts`'s, against `next start`. Local
development's half is developer tooling and has no test.

### The access boundary

Resolvers, pages and components reach a service and nothing below it
(CLAUDE.md rule 1). Two mechanisms enforce that, one for each direction a
shortcut could take:

- **Nothing above services imports the database layer.** `.oxlintrc.json`'s
  override for `src/graphql/**`, `src/app/**` and `src/components/**` bans a
  runtime import of anything under `src/db`: the repository and the client,
  and also `audit.ts`, the schema, the seed and `bootstrap.ts`. A resolver
  that needs an enum's values gets them from a service. `import type` stays
  legal, since that is how a resolver names a row type (DESIGN.md §7), and it
  can reach nothing. The client stays banned even as a type, under rule 2's
  own group. `src/lib` is outside the override because `lib/auth.ts` hands
  Better Auth the schema tables. The override restates the four top-level bans,
  because an override replaces the rule rather than merging with it
  ([`../db/repository-files.md`](../db/repository-files.md), "Where queries may be
  built").
- **No client component imports a service.** Every file under
  `src/modules/*/services` opens with `import 'server-only'`. Next resolves that marker
  to a build error in any client bundle that reaches it, whether directly or
  through a `lib` module in between, and wherever the `'use client'` file
  lives. Lint cannot do this, because it scopes a rule by path and a client
  component is marked by a directive, not by its folder. The package is not
  installed: Next ships and resolves it itself. `vitest.config.mts` aliases it to Next's empty stub, since a test is
  not a client bundle.

A runtime import of the client from those directories draws two diagnostics,
rule 2's and the boundary's: oxlint reports each matching group, and excluding
the client from the boundary group with `!**/db/connection` silences the
client group as well. Lint carries the boundary itself (MB.224 retired the
guard that re-ran its probes), and lint's `sorrel/service-server-only`
(`lint/sorrel-lint.js`) fails any file under `src/modules/*/services` that
does not open with the marker.
