## Pagination

Every list query paginates through one helper (CLAUDE.md rule 8): cursor-based,
25 rows by default, and never more than 100. A page of cards is the one exception
in the app's own reads: `CARD_PAGE_SIZE` (24) divides by one to four columns, so the
grid ends on a full row. `resolveNumberedPage` takes the size as its last argument,
and "Page X of Y" is counted with it. The admin tables and GraphQL's default stay at 25. A client asking for more gets 100,
with no error, whether it wrote `first: 1000` or `first: $n`. Each later task
that adds a list query adopts it in its own PR, and the guard below makes
forgetting fail in that PR.

```ts
builder.queryField('compendium', (t) =>
  t.pagedConnection({
    type: IngredientRef,
    args: { query: t.arg.string({ required: false }) },
    resolve: (_root, { query }, page) => listCompendium({ query }, page),
  }),
);
```

The field is a Relay connection. `@pothos/plugin-relay` builds the
`<Parent><Field>Connection` and `…Edge` types and a shared `PageInfo`, and adds
`first`, `after`, `last` and `before`. Edges and nodes are non-null. The plugin's
`Node` interface, global ids and `node`/`nodes` queries are switched off, so
an id is still the row's own uuid. Its offset-based helpers
(`resolveOffsetConnection`, `resolveArrayConnection`) are not used.

It runs in three layers, so the transport, the service and the repository
each keep to their own rules:

- **`src/lib/cursor.ts`** holds the page sizes and the cursor codec, and
  imports nothing from the server, because the browser loads it too: an
  address's hand-edited cursor is checked before it is sent. It encodes with
  `btoa` and `TextEncoder` rather than `Buffer`, which the browser would need
  a copy of, and writes the same base64url `Buffer` did, so a cursor in an old
  link still reads.
- **`src/lib/pagination.ts`** is pure. It re-exports `cursor.ts` for the
  server and holds `resolvePage`, which decodes the cursors and clamps the size with
  `@pothos/core`'s `parseCursorConnectionArgs`. It then asks for one row more
  than the page, because the extra row says whether another page follows, and
  builds `edges` and `pageInfo` from the answer. The `Cursor`, the
  `PageRequest` a finder is asked for and the page shapes are in
  `src/lib/types.ts`, which imports nothing, so a service names them without
  importing any runtime code.
- **`t.pagedConnection`** in `src/graphql/pagination.ts` is added to every
  field builder, the same way the Relay plugin adds `t.connection`.
  `builder.ts` imports it for that side effect. Its `resolve` receives a
  decoded, clamped `PageRequest`, never the client's `first` or `after`, so
  no resolver can skip the maximum or read a cursor as an offset.
  `edgeFields` declares fields on the edge beside `cursor` and `node`, each
  resolved from what the finder carried on its entry — `resolvePage` copies
  everything an entry holds but its cursor onto the edge. The compendium's
  `score` is the one so far. `count` adds `totalCount` and `countBefore` to
  the connection (below), and `authScopes` is the field's scope, as on any
  field (`privilegeChanges`'s `admin`, MB.199).
- **`findPage` and `findPageInWorkspace`** in the repository run the keyset
  query, and `findPageCount` counts a `findPage` list
  (claude-docs/db/keyset-pages.md, "Keyset pages").

**A cursor is the sort key and the id, never an offset**: base64url of
`{"k": [<part>, …], "i": <id>}`, one part per sort part. An offset moves when
a row is inserted or deleted ahead of the reader, and a key does not. Each part
is the text Postgres prints for the value. A `timestamptz` read into a JS `Date` keeps milliseconds and
loses microseconds, and a cursor built from it would replay every row in that
millisecond. A malformed cursor, or one whose key will not cast to the sort
column's type, or has a different number of parts from the list's sort, is
`InvalidCursor` from `src/lib/errors.ts`. `t.pagedConnection`
turns that into an `Invalid cursor` GraphQL error. It is never treated as "from
the start", which would return a page the client did not ask for.

**Page numbers: `totalCount` and `countBefore`**. A connection
declared with `count` carries two more fields beside `edges` and `pageInfo`:

```graphql
type QueryCompendiumConnection {
  edges: [QueryCompendiumConnectionEdge!]!
  pageInfo: PageInfo!
  totalCount: Int! # the rows the list holds under the field's arguments
  countBefore: Int # how many of them come before this page's first edge; null on an empty page
}
```

- **The client derives "Page X of Y".** For a page of `size` rows, the page
  is `floor(countBefore / size) + 1` and the number of pages is
  `max(1, ceil(totalCount / size))`. The admin pages, which read services
  rather than the connection, do it once in `resolveNumberedPage`
  (`src/lib/pagination.ts`), which reads a page through `resolvePage` and
  counts it from its first row. "Showing 11–20 of 26" is
  `countBefore + 1` to `countBefore + edges.length` of `totalCount`.
- **A count, so it has no base to guess.** The first page's `countBefore` is
  0 because no rows come before it. The name is not `startIndex`: Google's
  JSON style guide defines `startIndex` as one-based and OpenSearch counts it
  from 1 by default, and a client reading ours that way would label every
  range one short.
- **Last asks for `last: totalCount % size || size`**, not `last: size`.
  With 287 rows at 25, `last: 25` returns the final 25 rows, which have 262
  rows before them, so it would read as page 11 of 12. `last: 12` has 275
  before it and reads as page 12, the same page Next walks to. First is `first: size`, Prev
  `last: size, before: startCursor` and Next `first: size, after: endCursor`.
- **A position, never an offset.** `countBefore` is counted from the page's
  first key and is never used to find a page, so the cursor rule above
  stands. A row inserted ahead of the reader mid-walk shifts the label by
  one; the pages it walks are unchanged.
- **No numbered jump links.** Jumping to page 7 needs the cursor that opens
  it, which means ranking every match on every request, and it ties the pager
  to one page size ([`mb.105-plan.md`](../design-decisions/data.md#the-pager-counts-and-the-typeahead-is-the-first-page-of-a-search)).
- **One count per connection, and only when asked for.** The `count` option
  is a resolver of its own, `(parent, args, start, context)`, handed the
  page's first cursor decoded, or none on an empty page. The connection
  object carries it memoised, so selecting both fields runs one count and
  selecting neither runs none. The compendium's typeahead is the first
  page of the same search and selects neither.
- **Priced as `pageInfo` is**: each field is one under the connection, at the
  page size, whatever the count reads.

**Depth.** A connection costs two levels, `edges` and `node`, on top of its
field. A root connection holding one nested connection therefore uses all
seven levels: `{ a { edges { node { b { edges { node { name } } } } } } }`. A
list nested on an object stays a bare list where its parent bounds it, as
`User.memberships` is bounded by the covens a user joined (DESIGN.md §7). One
its parent does not bound is a connection like any other: `Workspace.members`
(M6.11), since a coven's roll grows with every invitation.

**Cost** is priced at the page each connection will fetch
(["Protections"](protections.md)).

**The guard.** `tests/guards/pagination.test.ts` reads the built schema and
fails a `Query` field that returns a bare list, and a `*Connection` field
without `first` and `after`. It also reads the files under `src/app/`, and
the `src/lib/` helpers that read a module for them, and fails one that hands a
service read a fixed size (`limit:` a number or a `*_LIMIT` constant, or
`first:` a number or `MAX_PAGE_SIZE`) rather than reading through `readNumberedPage` or
`readCursorPage`; a short list drawn whole by design is exempt only by name,
with its reason, in the guard. Lint's `sorrel/pagination-helper`
(`lint/sorrel-lint.js`) fails a `.connection(` call anywhere but
`src/graphql/pagination.ts`.

The tests: `tests/lib/pagination.test.ts` covers the numbers, the clamp and the
cursor codec. `tests/graphql/pagination.test.ts` covers the field over the
transport and its pricing, the count fields included. `tests/db/pagination.test.ts` covers the keyset
walk.

### line 106, Typeahead (cite the record)

A plain [Ingredient!]! typeahead field was rejected (needs a t.typeahead helper and an exception to rule 8); now recorded in design-decisions/data.md, "The pager counts, and the typeahead is the first page of a search"
