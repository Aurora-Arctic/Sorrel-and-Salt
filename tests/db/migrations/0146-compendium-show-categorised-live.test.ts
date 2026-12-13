import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { useTestDatabase } from '../../support/db/database';
import { insertIngredient } from '../../support/db/insert-ingredient';
import { fromRoot } from '../../support/paths';
import { A } from '../../support/as-user';
import { makeIngredient, makeVariant } from '../../support/fixtures';
import { BOOTSTRAP_USER_ID } from '@/db/bootstrap';
import { WORKSPACE_W_ID } from '@/db/seed/standard';

// Tests `0146`, which shows each live, hidden compendium entry holding a category on itself or on a live form, because the seed sets `shown` only on insert.
// It matches by category presence, not a seed-key list. The test database is already migrated, so the statements run again over rows each case writes.

const FILE = fromRoot('src/db/migrations/0146_compendium-show-categorised-live.sql');

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

// Invented groups and categories, so a case can retire one without touching the seeded vocabulary.
beforeAll(async () => {
  const stamps = { created_by: A.id, updated_by: A.id };
  const group = (name: string) => ({
    name,
    slug: name.toLowerCase().replace(' ', '-'),
    description: 'Invented',
    color_dark: '#5d8ab1',
    color_light: '#23201a',
    ...stamps,
  });
  const [live, second] = await sql`
    insert into category_groups ${sql([group('Show Live'), group('Show Gone')])} returning id`;
  const category = (name: string, groupId: string) => ({
    name,
    slug: name.toLowerCase().replace(' ', '-'),
    description: 'Invented',
    group_id: groupId,
    ...stamps,
  });
  await sql`
    insert into categories ${sql([
      category('Show Kept', live.id),
      category('Show Retired', live.id),
      category('Show Orphan', second.id),
    ])}`;
});

beforeEach(async () => {
  await sql`truncate ingredients cascade`;
});

// Read on each run rather than at import, so every case reaches its preconditions before the migration is looked for.
const statements = () =>
  readFileSync(FILE, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);

const run = async () => {
  for (const statement of statements()) await sql.unsafe(statement);
};

/** A hidden entry, as the seed writes one that landed with no category; `categories` on the entry, `formCategories` on its one form. */
async function hiddenEntry(
  name: string,
  options: {
    categories?: string[];
    formCategories?: string[];
    author?: string;
    workspaceId?: string | null;
  } = {},
): Promise<string> {
  const id = await insertIngredient(
    sql,
    makeIngredient({
      name,
      canonicalName: name.toLowerCase(),
      nomenclature: 'botanical',
      workspaceId: options.workspaceId ?? null,
      categories: options.categories ?? [],
      variants: [makeVariant({ form: 'Testform', categories: options.formCategories ?? [] })],
    }),
    options.author ?? BOOTSTRAP_USER_ID,
  );
  await sql`update ingredients set shown = false where id = ${id}`;
  return id;
}

const shown = async (id: string) => {
  const [row] = await sql<{ shown: boolean }[]>`select shown from ingredients where id = ${id}`;
  return row.shown;
};

/** The category pairs on `id`, split by owner, so a case proves the row it set up holds what it says. */
async function pairsOf(id: string) {
  const [row] = await sql<{ on_entry: number; on_form: number }[]>`
    select count(*) filter (where variant_id is null)::int as on_entry,
           count(*) filter (where variant_id is not null)::int as on_form
    from ingredient_categories where ingredient_id = ${id}`;
  return row;
}

describe('0146', () => {
  it('shows a live, hidden entry with a category on itself', async () => {
    const id = await hiddenEntry('Fixture Entrywort', { categories: ['Protection'] });
    expect(await pairsOf(id)).toEqual({ on_entry: 1, on_form: 0 });
    expect(await shown(id)).toBe(false);

    await run();

    expect(await shown(id)).toBe(true);
  });

  it('shows a live, hidden entry whose only category is on a live form', async () => {
    const id = await hiddenEntry('Fixture Formwort', { formCategories: ['Cleansing'] });
    expect(await pairsOf(id)).toEqual({ on_entry: 0, on_form: 1 });
    expect(await shown(id)).toBe(false);

    await run();

    expect(await shown(id)).toBe(true);
  });

  it('leaves hidden an entry with no category', async () => {
    const bare = await hiddenEntry('Fixture Barewort');
    const categorised = await hiddenEntry('Fixture Namedwort', { categories: ['Protection'] });
    expect(await pairsOf(bare)).toEqual({ on_entry: 0, on_form: 0 });
    expect(await shown(bare)).toBe(false);

    await run();

    expect(await shown(bare)).toBe(false);
    // Positive check beside the absence: the run did show a matching row.
    expect(await shown(categorised)).toBe(true);
  });

  it('leaves hidden an entry whose only category is on a deleted form', async () => {
    const id = await hiddenEntry('Fixture Goneformwort', { formCategories: ['Cleansing'] });
    await sql`
      update ingredient_variants set deleted_at = now(), deleted_by = ${A.id}
      where ingredient_id = ${id}`;
    const liveForm = await hiddenEntry('Fixture Liveformwort', { formCategories: ['Cleansing'] });
    // The pair outlives its form, since the join table is hard-deleted and a form's delete leaves it.
    expect(await pairsOf(id)).toEqual({ on_entry: 0, on_form: 1 });
    expect(await shown(id)).toBe(false);

    await run();

    expect(await shown(id)).toBe(false);
    expect(await shown(liveForm)).toBe(true);
  });

  it('leaves hidden an entry whose only category is soft-deleted, and one whose only category is in a soft-deleted group', async () => {
    const retired = await hiddenEntry('Fixture Retiredcatwort', { categories: ['Show Retired'] });
    const orphan = await hiddenEntry('Fixture Orphanwort', { formCategories: ['Show Orphan'] });
    const kept = await hiddenEntry('Fixture Keptwort', { categories: ['Show Kept'] });
    await sql`update categories set deleted_at = now(), deleted_by = ${A.id} where name = 'Show Retired'`;
    await sql`update category_groups set deleted_at = now(), deleted_by = ${A.id} where name = 'Show Gone'`;
    // Why either could be shown: each still has its pair stored.
    expect(await pairsOf(retired)).toEqual({ on_entry: 1, on_form: 0 });
    expect(await pairsOf(orphan)).toEqual({ on_entry: 0, on_form: 1 });
    expect(await shown(retired)).toBe(false);
    expect(await shown(orphan)).toBe(false);

    await run();

    expect(await shown(retired)).toBe(false);
    expect(await shown(orphan)).toBe(false);
    // Positive check beside the absence: a live category in a live group is shown.
    expect(await shown(kept)).toBe(true);
  });

  it('does not change a deleted entry with a category', async () => {
    const retired = await hiddenEntry('Fixture Retiredwort', { categories: ['Protection'] });
    await sql`update ingredients set deleted_at = now(), deleted_by = ${A.id} where id = ${retired}`;
    const live = await hiddenEntry('Fixture Livewort', { categories: ['Protection'] });
    expect(await pairsOf(retired)).toEqual({ on_entry: 1, on_form: 0 });
    const read = () => sql`
      select shown, deleted_at, updated_at, updated_by from ingredients where id = ${retired}`;
    const [before] = await read();
    expect(before.shown).toBe(false);
    expect(before.deleted_at).not.toBeNull();

    await run();

    const [after] = await read();
    expect(after).toEqual(before);
    expect(await shown(live)).toBe(true);
  });

  it("does not change a coven's own hidden entry with a category", async () => {
    const coven = await hiddenEntry('Fixture Covenwort', {
      categories: ['Protection'],
      formCategories: ['Cleansing'],
      author: A.id,
      workspaceId: WORKSPACE_W_ID,
    });
    const compendium = await hiddenEntry('Fixture Compendiumwort', { categories: ['Protection'] });
    expect(await pairsOf(coven)).toEqual({ on_entry: 1, on_form: 1 });
    const read = () => sql`
      select shown, updated_at, updated_by from ingredients where id = ${coven}`;
    const [before] = await read();
    expect(before.shown).toBe(false);

    await run();

    expect((await read())[0]).toEqual(before);
    expect(await shown(compendium)).toBe(true);
  });

  it("keeps a curator's updated_by on an entry it shows", async () => {
    const edited = await hiddenEntry('Fixture Editedwort', {
      categories: ['Protection'],
      author: A.id,
    });
    const [before] = await sql`select shown, updated_by from ingredients where id = ${edited}`;
    expect(before).toEqual({ shown: false, updated_by: A.id });

    await run();

    const [row] = await sql`select shown, updated_by from ingredients where id = ${edited}`;
    // The seed reads any stamp but its own as a person's edit, so the migration must not write one.
    expect(row).toEqual({ shown: true, updated_by: A.id });
  });

  it('changes data only, with no DDL statement', () => {
    const all = statements();
    expect(all.length).toBeGreaterThan(0);
    const ddl = all.filter((statement) =>
      /^(create|alter|drop|truncate|rename|comment|grant|revoke)\b/i.test(statement),
    );
    expect(ddl).toEqual([]);
    for (const statement of all) expect(statement).toMatch(/^(with\b[\s\S]*\b)?update\b/i);
  });

  it('changes nothing when run a second time', async () => {
    await hiddenEntry('Fixture Oncewort', { categories: ['Protection'] });
    await hiddenEntry('Fixture Barewort');
    await run();
    const read = () => sql`select id, shown, updated_by, updated_at from ingredients order by id`;
    const before = await read();

    await run();

    expect(await read()).toEqual(before);
  });
});
