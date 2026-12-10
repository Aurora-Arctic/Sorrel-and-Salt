## Rate limiting

Better Auth's limiter covers `/api/auth/*`. The app's own limits cover the
GraphQL route, two public pages and keeper invitations
(["The app's own per-client limits"](#the-apps-own-per-client-limits)); GraphQL's
query protections are graphql-armor's. MB.74 chose Better Auth's limiter over leaving the
shipped defaults ([`auth.md`, "Better Auth's plugin roster: what lands before launch, what waits"](../design-decisions/auth.md#better-auths-plugin-roster-what-lands-before-launch-what-waits)).

- **On wherever `NODE_ENV` is `production`**, which is every deploy (staging and
  hotfix previews included) and every `next start`, Playwright's server
  among them. Off under `next dev`, which compose's `app` runs, and Vitest.
  That is Better Auth's own default, written out in `rateLimit.enabled` so a
  bump cannot move it.
- **The limits are Better Auth's built-in rules**, keyed on client address
  and path: `/sign-in/*` 3 requests per 10 seconds, `/send-verification-email`
  3 per 60 seconds, and every other path 100 per 10 seconds. Past one, the
  endpoint answers `429` with `X-Retry-After` in seconds and runs nothing.
- **Counted in `rate_limits`** (`storage: 'database'`, the table in
  ["Tables"](tables.md)). One row per `<address>|<path>` key, incremented
  atomically through the adapter, with expired rows pruned in the background. In
  memory, Better Auth's default, each Fluid Compute instance would keep its own
  count and a cold one would forget. The cost is a read and a write per
  `/api/auth/*` request.
- **The client address is `x-vercel-forwarded-for`**
  (`advanced.ipAddress.ipAddressHeaders`). Vercel sets it to the address the
  connection came from, overwriting whatever a client sent, and it is the one
  of Vercel's three copies (`x-forwarded-for`, `x-real-ip`) that a proxy placed
  in front of Vercel could not overwrite. No other header is read, so a
  client varying its own `x-forwarded-for` stays in its bucket.
- **An unresolved address shares one bucket.** Better Auth trusts a header
  only when it holds exactly one address. Otherwise, at production, the
  request is keyed `no-trusted-ip|<path>` and one warning is logged per
  instance; on `/sign-in/social` that bucket is three sign-ins per ten seconds
  for everyone in it. Under `next dev` and Vitest it falls back to `127.0.0.1`
  instead. Off Vercel the header is absent, so a local `next start` counts
  every request in the shared bucket, which with one client is the same thing.
- **What staging carries.** Vercel documents all three headers as the
  client's single public address (its "Request headers" reference).
  <!-- MB.76: replace with what staging's requests were observed to carry. -->

## Rules the first-party sign-in routes add (Wave 16)

Email and password, passkeys and two-factor add routes under `/api/auth/*`. The
limiter counts them the same way, per client address and path, and the rules
below come from Better Auth's own source (`dist/api/rate-limiter/index.mjs` and
`dist/plugins/two-factor/index.mjs`) unless a task is named.

| Route                                                         | Limit              | Where the rule comes from                                                                 |
| ------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| `/sign-up/*`, `/change-password`, `/change-email`             | 3 per 10 seconds   | Better Auth's built-in rule, with `/sign-in/*`                                            |
| `/request-password-reset`, `/forget-password*`                | 3 per 60 seconds   | Better Auth's built-in rule, with `/send-verification-email`                              |
| `/reset-password` and `/reset-password/:token`                | 100 per 10 seconds | No special rule, so the every-other-path default; the token's 15-minute life is its guard |
| `/two-factor/*`                                               | 3 per 10 seconds   | The `twoFactor` plugin's own rule                                                         |
| `/passkey/*`, which includes `/passkey/verify-authentication` | 3 per 10 seconds   | A `customRules` entry M16.7 adds, because the passkey plugin ships no rate rule           |

The `/passkey/*` rule counts every passkey route, so it also limits listing,
renaming and removing passkeys on the account page, three a path per ten
seconds. Each path counts on its own, and a person renaming one passkey makes
one request, so the limit does not get in the way of the account page.

A plugin's rule replaces the built-in one for its paths, and an entry in
`rateLimit.customRules` replaces both. The `haveIBeenPwned` plugin has no rate
rule of its own and adds no route: it checks inside the routes above, with one
request to the Have I Been Pwned service per password set.

**The limiter slows an address; the lockout slows an account.** Guessing a
password from many addresses stays under the per-address count, so M16.5 counts
failed password sign-ins per account in `sign_in_failures`: every 5th failure
locks the password, for 1, 5 and 15 minutes and then 1 hour each time, the count
starts over after 24 hours with no failure, and nothing disables it for good
(DESIGN.md §8, "Passwords"; [`passwords.md`](passwords.md), "Lockout"). The `twoFactor` plugin also locks an
account after repeated wrong codes (10 failures for 900 seconds by default,
`accountLockout` in its options), and that lock, not M16.5's count, governs
wrong codes ([`two-factor.md`](two-factor.md), "Wrong codes").

## The app's own per-client limits

Four limits are the app's, not Better Auth's. Each counts requests in a fixed
window: the first request starts the window, and the count starts again once the
window has passed.

| Limit                | Counts                                                 | Figure                                                                          | A refused caller gets                                                                         |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| The GraphQL route    | Each request to `/api/graphql` that carries an address | 100 per 10 seconds (`CLIENT_LIMITS.graphql`)                                    | HTTP 429, `Retry-After`, and `RATE_LIMITED` in the error body                                 |
| The compendium page  | Each load of exactly `/compendium`, any query string   | 30 per 10 seconds (`CLIENT_LIMITS.compendium`)                                  | HTTP 429 and `Retry-After`, from the proxy                                                    |
| The help search page | Each load of exactly `/help/search`, any query string  | 30 per 10 seconds (`CLIENT_LIMITS['help-search']`)                              | HTTP 429 and `Retry-After`, from the proxy                                                    |
| Keeper invitations   | Each invitation a keeper sends, counted per keeper     | 20 per 60 minutes (`ADMIN_INVITATION_LIMIT`, `ADMIN_INVITATION_WINDOW_SECONDS`) | The `RATE_LIMITED` error (HTTP 429 over GraphQL), with no invitation written and no mail sent |

- **The address** is read only from `x-vercel-forwarded-for`
  (`clientAddress`, `src/lib/client-address.ts`), for the reasons given above. A
  request with no address is not counted, so a local `next start` is never
  limited. The keeper limit counts the keeper's account, not an address.
- **The counts sit in `support_send_counts`**, the `support` module's table,
  under an HMAC of the limit's name and the address or account, so the table
  holds no address. `assertUnderClientLimit`
  (`src/modules/support/services/client-limits.ts`) counts the first three
  limits. `createAdminInvitation` calls the same repository writer for the
  fourth, because `identity` may not import `support`
  ([`modules.md`](../modules.md), "Ownership").
- **The page limits run in the proxy**, since a page cannot answer 429. They
  count every request the proxy sees for the path, prefetches included. A
  compendium entry page and every other path are not counted. A count that
  fails for a reason other than the limit (the database is unreachable, for
  example) lets the page load and is logged with `console.error`.
- **The cost** is one count write (a transaction that takes a lock and updates
  one row) for every GraphQL request that carries an address. It is not
  measured.

### Prefetch and the compendium page's count

Each Quick Look eye on the compendium list links to
`/compendium?...&entry=<id>`, which is the counted path with a query string, so
a prefetch of it would count toward the page's 30. Nothing prefetches it today.
Next skips prefetching a link to a dynamic page unless the page has a `loading.*`
file, and none exists under `src/app`. A list shows 24 cards (`CARD_PAGE_SIZE`),
so adding a `loading.*` file to the compendium page would let each page view
prefetch up to 24 counted addresses. A card's own link goes to an entry page,
which is not counted. The proxy's `matcher` can exclude prefetch requests. That
is not done, because the header that marks a prefetch is set by the client.

## What the Vercel firewall does

- **Bot Protection** challenges requests from non-browser clients, except
  verified bots. That is what answers a script with a 429 challenge.
- **One custom rule** denies three search-optimisation crawlers by user agent:
  AhrefsBot, SemrushBot and SERanking.
- **One custom rule** counts requests to `/sign-in` and `/compendium` per
  address and only logs them. The firewall refuses no client by rate, so the
  app's limits above are the only ones that do.
- **The AI Crawlers and AI Assistants rulesets** only log. BotID is not
  installed.

## Auditing the site past the challenge

An audit request sends the header `x-bot-bypass`, with the value kept in
`.env.local` under the name `BOT_BYPASS`. The firewall rule that matches the
header, with the action Bypass, is added in the dashboard by the owner.
