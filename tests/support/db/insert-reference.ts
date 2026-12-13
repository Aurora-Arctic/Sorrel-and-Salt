import type postgres from 'postgres';
import type { ReferenceSeed } from './types';
import type { CitationFields } from './types';

const BOOK = { kind: 'book', title: 'A Herbal of Fixture Covens', published: '1988' };

export async function insertReference(
  sql: postgres.Sql,
  fields: ReferenceSeed,
  author: string,
): Promise<string> {
  const [row] = await sql`
    insert into "references" ${sql({ ...BOOK, ...fields, created_by: author, updated_by: author })}
    returning id`;
  return row.id as string;
}

export async function insertReferenceLink(
  sql: postgres.Sql,
  ingredientId: string,
  referenceId: string,
  author: string,
  locator: string | null = null,
  citation: CitationFields = {},
): Promise<string> {
  const [row] = await sql`
    insert into reference_links ${sql({
      ingredient_id: ingredientId,
      reference_id: referenceId,
      locator,
      ...citation,
      created_by: author,
      updated_by: author,
    })}
    returning id`;
  return row.id as string;
}

export async function insertVariantReferenceLink(
  sql: postgres.Sql,
  variantId: string,
  referenceId: string,
  author: string,
  locator: string | null = null,
  citation: CitationFields = {},
): Promise<string> {
  const [row] = await sql`
    insert into reference_links ${sql({
      ingredient_variant_id: variantId,
      reference_id: referenceId,
      locator,
      ...citation,
      created_by: author,
      updated_by: author,
    })}
    returning id`;
  return row.id as string;
}
