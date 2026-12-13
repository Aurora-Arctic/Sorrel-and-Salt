import { readFileSync, readdirSync } from 'node:fs';
import { buildSchema, getNullableType, isInputObjectType, isListType, isObjectType } from 'graphql';
import { describe, expect, it } from 'vitest';
import { fromRoot } from '../support/paths';

// Every list a GraphQL caller can send reaches a service through a zod schema that caps it. The SDL names each list; the module
// validation folders are where its schema lives. A list's name is matched to the schema keys of the same name: at least one zod array
// under that key, and every one of them carrying a max, or the list is reported.

const schema = buildSchema(readFileSync(fromRoot('src/graphql/schema.graphql'), 'utf8'));
const isList = (type: Parameters<typeof getNullableType>[0]) => isListType(getNullableType(type));

/** Every list argument and list input field of the SDL, as `Type.field` or `Type.field(argument)`, with the name a schema keys it by. */
const graphqlLists = Object.values(schema.getTypeMap()).flatMap((type) => {
  if (type.name.startsWith('__')) return [];
  if (isInputObjectType(type)) {
    return Object.values(type.getFields())
      .filter((field) => isList(field.type))
      .map((field) => ({ at: `${type.name}.${field.name}`, key: field.name }));
  }
  if (isObjectType(type)) {
    return Object.values(type.getFields()).flatMap((field) =>
      field.args
        .filter((arg) => isList(arg.type))
        .map((arg) => ({ at: `${type.name}.${field.name}(${arg.name})`, key: arg.name })),
    );
  }
  return [];
});

const VALIDATION = fromRoot('src/modules');
const validationFiles = readdirSync(VALIDATION, { recursive: true, encoding: 'utf8' })
  .filter((file) => /^[^/]+\/validation\/.*\.ts$/.test(file))
  .map((file) => `${VALIDATION}/${file}`);
const validationExports = await Promise.all(
  validationFiles.map(
    (file) => import(/* @vite-ignore */ file) as Promise<Record<string, unknown>>,
  ),
);

const defOf = (value: unknown): Record<string, unknown> | undefined => {
  const zod = (value as { _zod?: { def?: Record<string, unknown> } } | null)?._zod;
  return typeof zod?.def === 'object' ? zod.def : undefined;
};

const hasMax = (def: Record<string, unknown>) =>
  ((def.checks as unknown[] | undefined) ?? []).some(
    (check) => defOf(check)?.check === 'max_length',
  );

/** The first array a schema is, under its optional, nullable, default and pipe wrappers. */
function arrayIn(value: unknown, seen = new Set<unknown>()): Record<string, unknown> | undefined {
  const def = defOf(value);
  if (!def || seen.has(value)) return undefined;
  seen.add(value);
  if (def.type === 'array') return def;
  return arrayIn(def.innerType, seen) ?? arrayIn(def.in, seen);
}

/** For every object key under any exported schema, whether each zod array found under it carries a max. */
const capsByKey = new Map<string, boolean[]>();
function collect(value: unknown, seen: Set<unknown>) {
  const def = defOf(value);
  if (!def || seen.has(value)) return;
  seen.add(value);
  if (def.type === 'object') {
    for (const [key, field] of Object.entries(def.shape as Record<string, unknown>)) {
      const array = arrayIn(field);
      if (array) capsByKey.set(key, [...(capsByKey.get(key) ?? []), hasMax(array)]);
    }
  }
  const children = [def.innerType, def.in, def.out, def.element, def.shape, def.options].flatMap(
    (child) =>
      Array.isArray(child)
        ? child
        : child && !defOf(child) && typeof child === 'object'
          ? Object.values(child)
          : [child],
  );
  for (const child of children) collect(child, seen);
}
const seen = new Set<unknown>();
for (const exports of validationExports) {
  for (const value of Object.values(exports)) collect(value, seen);
}

// An entry here is a list the guard lets through uncapped. It stays empty.
const ALLOWED_UNCAPPED: string[] = [];

describe('GraphQL list caps', () => {
  it('finds the lists and the schemas it checks', () => {
    expect(graphqlLists.length).toBeGreaterThan(50);
    expect(validationFiles.length).toBeGreaterThan(20);
    expect(capsByKey.size).toBeGreaterThan(10);
  });

  it('reaches every GraphQL list through a schema that caps it', () => {
    const uncapped = graphqlLists
      .filter(({ key }) => {
        const caps = capsByKey.get(key);
        return !caps || caps.length === 0 || caps.includes(false);
      })
      .map(({ at }) => at)
      .filter((at) => !ALLOWED_UNCAPPED.includes(at));

    expect(uncapped).toEqual([]);
  });
});
