import type { UseFormSetError } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { GraphQLClientError } from '@/lib/graphql-client-error';
import {
  GENERIC_FAILURE,
  failureMessage,
  fieldMessage,
  notDone,
  placeServerIssues,
  readGraphqlFailure,
  readGraphqlFailureCode,
  readGraphqlIssues,
} from '@/lib/graphql-failure';
import type { Values } from './types';

function refusal(
  fieldErrors: { path: (string | number)[]; message: string }[],
): GraphQLClientError {
  return new GraphQLClientError({
    status: 200,
    errors: [{ message: 'Invalid input', extensions: { code: 'VALIDATION', fieldErrors } }],
  });
}

const flat = ({ path }: { path: (string | number)[] }) =>
  path.length === 1 && (path[0] === 'name' || path[0] === 'description')
    ? (path[0] as keyof Values)
    : undefined;

describe('placeServerIssues', () => {
  it('sets each field issue beside its field and joins the rest into the root', () => {
    const setError = vi.fn<UseFormSetError<Values>>();

    const placed = placeServerIssues(
      refusal([
        { path: ['name'], message: 'NAME' },
        { path: ['slug'], message: 'ELSEWHERE' },
        { path: ['description'], message: 'DESCRIPTION' },
        { path: ['name', 0], message: 'DEEPER' },
      ]),
      setError,
      flat,
    );

    expect(placed).toBe(true);
    expect(setError.mock.calls).toEqual([
      ['name', { type: 'server', message: 'NAME' }],
      ['description', { type: 'server', message: 'DESCRIPTION' }],
      ['root', { type: 'server', message: 'ELSEWHERE DEEPER' }],
    ]);
  });

  it('shows a root message once however many issues state it', () => {
    const setError = vi.fn<UseFormSetError<Values>>();

    placeServerIssues(
      refusal([
        { path: ['slug'], message: 'SAME' },
        { path: ['slug', 0], message: 'SAME' },
        { path: ['slug', 1], message: 'OTHER' },
      ]),
      setError,
      flat,
    );

    expect(setError.mock.calls).toEqual([['root', { type: 'server', message: 'SAME OTHER' }]]);
  });

  it('puts a failure with no issues of its own in the root', () => {
    const setError = vi.fn<UseFormSetError<Values>>();

    expect(placeServerIssues(new Error('offline'), setError, flat)).toBe(true);
    expect(setError.mock.calls).toEqual([['root', { type: 'server', message: GENERIC_FAILURE }]]);
  });

  it('places nowhere an issue the form takes up itself', () => {
    const setError = vi.fn<UseFormSetError<Values>>();

    const placed = placeServerIssues(
      refusal([{ path: ['redirect'], message: 'ASK' }]),
      setError,
      () => false,
    );

    expect(placed).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });
});

describe('fieldMessage', () => {
  it('gives the message only for the input the failure names', () => {
    const failure = { field: { name: 'note', message: 'Too long' } };
    expect(fieldMessage(failure, 'note')).toBe('Too long');
    expect(fieldMessage(failure, 'body')).toBeUndefined();
    expect(fieldMessage({ alert: 'Down' }, 'note')).toBeUndefined();
  });
});

describe('readGraphqlFailureCode', () => {
  it('reads the code of a refused request and nothing from any other failure', () => {
    const refused = new GraphQLClientError({
      status: 200,
      errors: [{ message: 'Gone', extensions: { code: 'NOT_FOUND' } }],
    });
    expect(readGraphqlFailureCode(refused)).toBe('NOT_FOUND');
    expect(readGraphqlFailureCode(new Error('offline'))).toBeUndefined();
  });
});

describe('notDone', () => {
  it('names what was not done and says to try again', () => {
    expect(notDone('The spell', 'saved')).toBe('The spell was not saved. Try again.');
  });

  it('says "were" for a plural thing', () => {
    expect(notDone('The cards', 'minted', { plural: true })).toBe(
      'The cards were not minted. Try again.',
    );
  });

  it('ends with the step given in place of "Try again."', () => {
    expect(notDone('The attempts', 'loaded', { plural: true, next: 'Reload the page.' })).toBe(
      'The attempts were not loaded. Reload the page.',
    );
  });
});

describe('a request with no usable answer', () => {
  const SENTENCE = 'The spell was not saved. Try again.';

  // Each way a request ends without a usable answer: the fetch rejects, the body is not
  // GraphQL (a gateway's 502 page), or the first error carries no message.
  const unanswered: [string, unknown][] = [
    ['a rejected fetch', new TypeError('Failed to fetch')],
    ['a body with no errors', new GraphQLClientError({ status: 502, errors: undefined })],
    [
      'an error with no message',
      new GraphQLClientError({ status: 200, errors: [{ message: '' }] }),
    ],
  ];

  it('keeps the generic sentence for a caller that names no action', () => {
    expect(GENERIC_FAILURE).toBe("That didn't work. Please try again.");
    expect(failureMessage(new TypeError('Failed to fetch'))).toBe(GENERIC_FAILURE);
  });

  it.each(unanswered)("shows the caller's sentence after %s", (_kind, error) => {
    expect(failureMessage(error, SENTENCE)).toBe(SENTENCE);
    expect(readGraphqlFailure(error, [], SENTENCE)).toEqual({ alert: SENTENCE });
    expect(readGraphqlIssues(error, SENTENCE)).toEqual([{ path: [], message: SENTENCE }]);
  });

  it("puts the caller's sentence in the root of a form", () => {
    const setError = vi.fn<UseFormSetError<Values>>();

    expect(placeServerIssues(new TypeError('Failed to fetch'), setError, flat, SENTENCE)).toBe(
      true,
    );
    expect(setError.mock.calls).toEqual([['root', { type: 'server', message: SENTENCE }]]);
  });

  it('never replaces a refusal the server words itself', () => {
    const refused = new GraphQLClientError({
      status: 200,
      errors: [{ message: 'No such spell', extensions: { code: 'NOT_FOUND' } }],
    });

    expect(failureMessage(refused, SENTENCE)).toBe('No such spell');
    expect(readGraphqlFailure(refused, [], SENTENCE)).toEqual({ alert: 'No such spell' });
  });

  it('never replaces a validation issue the server sends', () => {
    const setError = vi.fn<UseFormSetError<Values>>();
    const issues = refusal([
      { path: ['name'], message: 'NAME' },
      { path: ['slug'], message: 'ELSEWHERE' },
    ]);

    placeServerIssues(issues, setError, flat, SENTENCE);

    expect(setError.mock.calls).toEqual([
      ['name', { type: 'server', message: 'NAME' }],
      ['root', { type: 'server', message: 'ELSEWHERE' }],
    ]);
    expect(failureMessage(issues, SENTENCE)).toBe('NAME');
  });
});
