## Errors

A service ends a call it cannot perform by throwing one of three types from
`src/lib/errors.ts` (`auth/service-session.md`, "The service-level session, and the three
errors"). None of them carries a GraphQL code, because a seed or a script has
no use for one. The code is attached on the way out, by `src/graphql/errors.ts`'s
`maskError`, which the route passes to Yoga as `maskedErrors` (MB.43;
DESIGN.md §7, "Errors"). A fourth, `StaleWrite`, is no refusal: a
revisioned write named a revision the row has since moved past
(`../autosave.md`, "The server's half"). `AccessPaused` is a
`Forbidden` with its own code: the member holds a seat in the coven, but an
owner has paused their access to it, until `pausedUntil` or with no end when it
is `null`. It also answers a session whose site access is paused, on any call
outside the signed-in support form. `InUse` is a `Forbidden` with its own code too: a curated value's delete refused while live compendium entries hold it, carrying those entries as the compendium list's address parameters (`categories` or `deities` by slug, `forms`, `zodiac` or `celestialBodies` by name), so a client can link to them. `SecondFactorRequired` is a `Forbidden` with its own code: a Keeper or Curator without two-factor or a passkey (`../auth/two-factor.md`, "Staff need a second step"). A client tells each from a stranger's bare `FORBIDDEN` by the code:

| Thrown                 | `extensions.code`        | Also carries                                         |
| ---------------------- | ------------------------ | ---------------------------------------------------- |
| `ValidationError`      | `VALIDATION`             | `extensions.fieldErrors`, one per issue, in order    |
| `AccessPaused`         | `ACCESS_PAUSED`          | `extensions.pausedUntil`, an ISO time or `null`      |
| `InUse`                | `IN_USE`                 | `extensions.heldBy`, the compendium list's filter    |
| `SecondFactorRequired` | `SECOND_FACTOR_REQUIRED` | —                                                    |
| `SessionNotFresh`      | `SESSION_NOT_FRESH`      | —                                                    |
| `Forbidden`            | `FORBIDDEN`              | —                                                    |
| `NotFound`             | `NOT_FOUND`              | —                                                    |
| `StaleWrite`           | `STALE_WRITE`            | `extensions.currentRevision`, the row's revision now |
| any other error        | masked                   | —                                                    |

- **The message is the service's, verbatim.** It is what names the colliding
  entry, the ratio that failed, or why a spell cannot be made private again.
  Rewriting it at the transport is how those turn back into "Invalid input".
- **Masking stays on, in every environment.** Anything that is not one of the
  four leaves as `Unexpected error.` with `code: INTERNAL_SERVER_ERROR`, and
  no message, stack or constraint name. That includes local development:
  Yoga's own default returns the original message and stack there under
  `extensions.originalError`, so the mapping calls Yoga's `maskError` with dev
  mode forced off. The server log still gets the unmasked error, because Yoga
  logs whatever it masks.
- **A GraphQL error the schema raised on purpose passes through unchanged.**
  For example, the pagination helper's `Invalid cursor` or a validation
  failure against the document. Those are already written for the client.
- **Each error is mapped on its own.** A response's other errors, and the
  fields that resolved, are unaffected. A refusal on a non-null root field
  still nulls `data`, since the builder defaults every field to non-null.
- **A refusal is an error response, not a payload.** The mutation answers
  `data: null`. When the throw comes from inside `withAudit`, the transaction
  rolls back, so nothing was written. `tests/db/graphql-refusal-writes-nothing.test.ts`
  asserts both.
- **The mapped error carries no `originalError`.** Yoga counts a GraphQL error
  that wraps another as unexpected, and would answer a response with no
  `data` with a 500. A refusal is a 200, like every other GraphQL answer.

Auth scopes throw the same `Forbidden` a service does (`unauthorizedError` in
the builder), so a scope refusal and a service refusal look the same to the
client. On the client, the client wrapper rejects with a `GraphQLClientError` whose
`errors[].extensions` carries the code and the field errors. Forms
read them back through react-hook-form's `setError` (DESIGN.md §7). A
`STALE_WRITE` rejects with `StaleWriteError`, a `GraphQLClientError` subclass
carrying `currentRevision`, so the autosave hook can tell a lost race from a
failure without reading codes.

The tests: `tests/graphql/errors.test.ts` covers each type and the masking
through a Yoga instance built on a throwaway schema.
`tests/app/api/graphql/route.test.ts` shows the route itself carries the
mapping, using `me` signed out. `tests/support/msw/graphql.ts`'s
`mockGraphQLError` produces the same body for component tests
(`testing/where-tests-live.md`).
