import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { useTestDatabase } from '../../support/db/database';
import { insertIngredient } from '../../support/db/insert-ingredient';
import { fromRoot } from '../../support/paths';
import { A } from '../../support/as-user';
import { makeIngredient, makeVariant } from '../../support/fixtures';
import { BOOTSTRAP_USER_ID } from '@/db/bootstrap';
import { WORKSPACE_W_ID } from '@/db/seed/standard';

// A migration test, retired once `0145` is in production's journal. `0145` shows the 49 compendium entries that gained categories
// after the seed had already written them hidden, since the seed sets `shown` only when it first inserts a row. The test database is
// already migrated and empty of compendium rows, so the statements run again over rows each case writes. The 49 seed keys are the
// real ones, which the migration matches; every other name is invented.

const FILE = fromRoot('src/db/migrations/0145_compendium-show-categorised-entries.sql');

// Each entry's identity as the seed keys it (`identityOf`): its formal name, or its label without one, lower-cased.
const CATEGORISED = [
  'vangueria infausta',
  'agapanthus praecox',
  'beeswax',
  'vigna unguiculata',
  'nymphaea nouchali var. caerulea',
  'boophone disticha',
  'tarchonanthus camphoratus',
  'ranunculus multifidus',
  'erythrina lysistemon',
  'deinbollia oblongifolia',
  'holy water',
  'tabernanthe iboga',
  'helichrysum',
  'kaolinite',
  'cola nitida',
  'palm wine',
  'margaritaria discoidea',
  'acokanthera oblongifolia',
  'raphia',
  'crinum macowanii',
  'erythrophleum suaveolens',
  'steatite',
  'stibnite',
  'rumex sagittatus',
  'clitoria ternatea',
  'mesua ferrea',
  'ghee',
  'tinospora cordifolia',
  'rauvolfia serpentina',
  'valeriana jatamansi',
  'artocarpus heterophyllus',
  'kumkuma',
  'nyctanthes arbor-tristis',
  'strychnos nux-vomica',
  'butea monosperma',
  'cissampelos pareira',
  'boerhavia diffusa',
  'elaeocarpus angustifolius',
  'sacred ash',
  'alstonia scholaris',
  'asparagus racemosus',
  'sindoor',
  'embelia ribes',
  'aqeeq',
  'bdellium',
  'bezoar',
  'vitex agnus-castus',
  'origanum syriacum',
  'typha domingensis',
] as const;

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

beforeEach(async () => {
  await sql`truncate ingredients cascade`;
});

// Read on each run rather than at import, so every case reaches its preconditions before the migration is looked for.
const run = async () => {
  const statements = readFileSync(FILE, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
  for (const statement of statements) await sql.unsafe(statement);
};

/** A hidden entry keyed `seedKey`, as the seed left each of the 49 before its categories landed. */
async function hiddenEntry(
  seedKey: string,
  options: { name?: string; author?: string; workspaceId?: string | null } = {},
): Promise<string> {
  const id = await insertIngredient(
    sql,
    makeIngredient({
      name: options.name ?? `Fixture ${seedKey}`,
      canonicalName: seedKey,
      nomenclature: 'botanical',
      workspaceId: options.workspaceId ?? null,
      variants: [makeVariant({ form: 'Testform' })],
    }),
    options.author ?? BOOTSTRAP_USER_ID,
  );
  await sql`update ingredients set seed_key = ${seedKey}, shown = false where id = ${id}`;
  return id;
}

const shown = async (id: string) => {
  const [row] = await sql<{ shown: boolean }[]>`select shown from ingredients where id = ${id}`;
  return row.shown;
};

describe('0145', () => {
  it('shows each of the 49 categorised entries the seed left hidden', async () => {
    expect(new Set(CATEGORISED).size).toBe(49);
    const ids = await Promise.all(CATEGORISED.map((key) => hiddenEntry(key)));
    // Why the test could pass with a migration that does nothing: every row must start hidden.
    for (const id of ids) expect(await shown(id)).toBe(false);

    await run();

    for (const id of ids) expect(await shown(id)).toBe(true);
  });

  it('leaves hidden an entry outside the 49', async () => {
    const outside = await hiddenEntry('fixture testwort');
    const inside = await hiddenEntry('beeswax');
    expect(await shown(outside)).toBe(false);

    await run();

    expect(await shown(outside)).toBe(false);
    // Positive check beside the absence: the run did show a matching row.
    expect(await shown(inside)).toBe(true);
  });

  it('matches the seed key and never the name', async () => {
    const relabelled = await hiddenEntry('vangueria infausta', { name: 'Fixture Relabelled' });
    const namedAlike = await hiddenEntry('fixture namesake', { name: 'Beeswax' });

    await run();

    expect(await shown(relabelled)).toBe(true);
    expect(await shown(namedAlike)).toBe(false);
  });

  it('does not touch a soft-deleted row holding one of the 49 seed keys', async () => {
    const retired = await hiddenEntry('ghee');
    await sql`update ingredients set deleted_at = now(), deleted_by = ${A.id} where id = ${retired}`;
    // The live twin may share the key only because the unique index skips deleted rows.
    const live = await hiddenEntry('ghee');
    const [before] = await sql`
      select shown, deleted_at, updated_at, updated_by from ingredients where id = ${retired}`;
    expect(before.shown).toBe(false);
    expect(before.deleted_at).not.toBeNull();

    await run();

    const [after] = await sql`
      select shown, deleted_at, updated_at, updated_by from ingredients where id = ${retired}`;
    expect(after).toEqual(before);
    expect(await shown(live)).toBe(true);
  });

  it("leaves hidden a coven's own entry holding one of the 49 seed keys", async () => {
    const coven = await hiddenEntry('kumkuma', { workspaceId: WORKSPACE_W_ID });
    const compendium = await hiddenEntry('sindoor');
    expect(await shown(coven)).toBe(false);

    await run();

    expect(await shown(coven)).toBe(false);
    expect(await shown(compendium)).toBe(true);
  });

  it("keeps a curator's updated_by on an entry it shows", async () => {
    const edited = await hiddenEntry('kaolinite', { author: A.id });

    await run();

    const [row] = await sql`select shown, updated_by from ingredients where id = ${edited}`;
    // The seed reads any stamp but its own as a person's edit, so the migration must not write one.
    expect(row).toEqual({ shown: true, updated_by: A.id });
  });

  it('changes nothing when run a second time', async () => {
    await hiddenEntry('steatite');
    await hiddenEntry('fixture testwort');
    await run();
    const before = await sql`select id, shown, updated_by, updated_at from ingredients order by id`;

    await run();

    expect(
      await sql`select id, shown, updated_by, updated_at from ingredients order by id`,
    ).toEqual(before);
  });
});
