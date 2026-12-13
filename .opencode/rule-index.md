# Rule index

OpenCode reads no `paths:` frontmatter. Before your first edit in an area, read the matching file in `.claude/rules/`: find the glob below that covers the file you will edit.

## [components.md](../.claude/rules/components.md)

- `src/components/**`
- `src/scss/**`
- `src/app/**/*.tsx`
- `src/emails/**`
- `.storybook/**`
- `tests/components/**`

## [database.md](../.claude/rules/database.md)

- `src/db/**`
- `src/modules/*/schema/**`
- `src/modules/*/services/**`
- `tests/db/**`
- `tests/modules/**`
- `tests/support/db/**`
- `scripts/db-seed.ts`
- `scripts/check-destructive-ddl.ts`
- `scripts/db-generate.ts`
- `scripts/migrate.ts`
- `drizzle.config.ts`

## [domain.md](../.claude/rules/domain.md)

- `src/modules/**`
- `src/db/seed/**`
- `compendium/**`

## [graphql.md](../.claude/rules/graphql.md)

- `src/graphql/**`
- `src/modules/*/graphql/**`
- `src/modules/*/loaders/**`
- `src/gql/**`
- `src/app/api/graphql/**`
- `src/lib/graphql-client.ts`
- `codegen.ts`
- `tests/graphql/**`

## [task-tracking.md](../.claude/rules/task-tracking.md)

- `claude-docs/TASKS.md`
- `claude-docs/tasks/**`
- `claude-docs/waves/**`
- `claude-docs/task-tracking.md`
- `scripts/task-board.mjs`
- `scripts/tasks-md.mjs`
- `.claude/skills/**`
- `.github/workflows/close-task-on-merge.yml`

## [testing.md](../.claude/rules/testing.md)

- `tests/**`
- `vitest*.mts`
- `playwright.config.ts`

## [voice.md](../.claude/rules/voice.md)

- `src/components/**`
- `src/app/**/*.tsx`
- `src/emails/**`
- `src/lib/invitation-cards/**`
- `src/lib/site.ts`
- `src/lib/text.ts`
- `src/db/seed/help-content/**`
- `documents/**`
- `compendium/**`

## [writing.md](../.claude/rules/writing.md)

- `claude-docs/**/*.md`
- `.claude/**/*.md`
- `CLAUDE.md`
- `README.md`
- `src/db/migrations/*.ack.md`
