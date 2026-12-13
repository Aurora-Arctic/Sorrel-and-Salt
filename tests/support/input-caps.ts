import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import type { ZodType } from 'zod';
import { ValidationError } from '@/lib/errors';
import { limitMessage } from '@/lib/formats';
import type { Answer } from './graphql/types';

/** Text of exactly `length` characters that every format leaves as it is. */
export const textOf = (length: number) => 'a'.repeat(length);

const PHRASES = '"testwort hearth" -bramble ';

/**
 * A search text of exactly `length` characters made of quoted phrases and `-` exclusions, ending on a letter so no trim
 * shortens it.
 */
export const searchTextOf = (length: number) =>
  `${PHRASES.repeat(Math.ceil(length / PHRASES.length)).slice(0, length - 1)}x`;

/** `count` different short texts, so a list refusing repeats does not refuse them first. */
export const distinctTexts = (count: number) =>
  Array.from({ length: count }, (_, index) => `Testwort ${index}`);

/** `count` different row ids that name nothing. */
export const rowIds = (count: number) => Array.from({ length: count }, () => randomUUID());

/** The path of every issue a parse raised, empty when it passed. */
export function refusedPaths(schema: ZodType, input: unknown): PropertyKey[][] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path);
}

/** What `promise` was refused with, or undefined when it resolved. */
export const refusalOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );

/** A service call over a cap is refused as invalid input, at `path`. */
export async function expectRefusedAt(promise: Promise<unknown>, path: readonly PropertyKey[]) {
  const refusal = await refusalOf(promise);
  expect(refusal, 'refused as invalid input').toBeInstanceOf(ValidationError);
  expect((refusal as ValidationError).issues.map((issue) => issue.path)).toContainEqual(path);
}

/** A GraphQL answer refused as invalid input at `path`, with the limit's own message. */
export function expectAnswerRefusedAt(
  answer: Answer<unknown>,
  path: readonly (string | number)[],
  limit: number,
) {
  const [error] = answer.errors ?? [];
  expect(error?.extensions?.code, 'refused as invalid input').toBe('VALIDATION');
  expect(error?.extensions?.fieldErrors).toContainEqual({
    path: [...path],
    message: limitMessage(limit),
  });
}

/**
 * The input `build(limit)` makes passes whole, and `build(limit + 1)` is refused at `path`.
 * `build` is handed a size, a length for a text and a count for a list.
 */
export function expectCap(
  schema: ZodType,
  build: (size: number) => unknown,
  limit: number,
  path: readonly PropertyKey[],
) {
  expect(refusedPaths(schema, build(limit)), `refused at the cap of ${limit}`).toEqual([]);
  expect(refusedPaths(schema, build(limit + 1)), `one over the cap of ${limit}`).toContainEqual(
    path,
  );
}
