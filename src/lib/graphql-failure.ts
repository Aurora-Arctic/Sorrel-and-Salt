import type { ErrorOption } from 'react-hook-form';
import { GraphQLClientError } from './graphql-client-error';
import type { Failure, HeldBy, NotDoneOptions, ValidationIssue } from './types';

// One reader for a failed GraphQL request from the browser, so no form or button unpacks the error itself. Client-safe.
// The shape it reads is in claude-docs/graphql/errors.md, "Errors".

/** The one sentence for a request that got no usable answer: a network fault, a crash, a refusal with no message. */
export const GENERIC_FAILURE = 'That did not work. Try again.';

/** The sentence for an action that got no usable answer: "The spell was not saved. Try again." `thing` opens the sentence. */
export function notDone(thing: string, done: string, options: NotDoneOptions = {}): string {
  const { plural = false, next = 'Try again.' } = options;
  return `${thing} ${plural ? 'were' : 'was'} not ${done}. ${next}`;
}

// The failure sentences more than one screen says, each written once.
export const INGREDIENT_NOT_ADDED = notDone('The ingredient', 'added');
export const INGREDIENT_NOT_DELETED = notDone('The ingredient', 'deleted');
export const INGREDIENT_NOT_LOADED = notDone('The ingredient', 'loaded');
export const INVITATION_NOT_ACCEPTED = notDone('The invitation', 'accepted');
export const INVITATION_NOT_REVOKED = notDone('The invitation', 'revoked');
export const INVITATION_NOT_SENT = notDone('The invitation', 'sent');
export const REPLY_NOT_SENT = notDone('The reply', 'sent');
export const REQUEST_NOT_RESOLVED = notDone('The request', 'resolved');
export const REQUEST_NOT_SENT = notDone('The request', 'sent');
export const ROLE_NOT_CHANGED = notDone('The role', 'changed');

/** A VALIDATION issue whose path starts with one of `fields` is a `field`; any other failure is an `alert`. */
export function readGraphqlFailure(
  error: unknown,
  fields: readonly string[] = [],
  fallback: string = GENERIC_FAILURE,
): Failure {
  if (!(error instanceof GraphQLClientError)) return { alert: fallback };
  const first = error.errors?.[0];
  const extensions = first?.extensions as
    { code?: string; fieldErrors?: { path: (string | number)[]; message: string }[] } | undefined;
  if (extensions?.code === 'VALIDATION') {
    const issue = extensions.fieldErrors?.find(
      ({ path }) => typeof path[0] === 'string' && fields.includes(path[0]),
    );
    if (issue) return { field: { name: String(issue.path[0]), message: issue.message } };
  }
  return { alert: first?.message || fallback };
}

/** The code a refused request carries (`NOT_FOUND`, `VALIDATION`, ...), or undefined for any other failure. */
export function readGraphqlFailureCode(error: unknown): string | undefined {
  if (!(error instanceof GraphQLClientError)) return undefined;
  return (error.errors?.[0]?.extensions as { code?: string } | undefined)?.code;
}

/** A VALIDATION refusal gives its own list; anything else is one issue with no path. */
export function readGraphqlIssues(
  error: unknown,
  fallback: string = GENERIC_FAILURE,
): ValidationIssue[] {
  if (error instanceof GraphQLClientError) {
    const extensions = error.errors?.[0]?.extensions as
      { code?: string; fieldErrors?: ValidationIssue[] } | undefined;
    if (extensions?.code === 'VALIDATION' && extensions.fieldErrors?.length) {
      return extensions.fieldErrors;
    }
  }
  return [{ path: [], message: readGraphqlFailure(error, [], fallback).alert ?? fallback }];
}

/** The one sentence to show for a failed request: the first issue of a VALIDATION refusal, else the error's own message, else `fallback` (default GENERIC_FAILURE). */
export function failureMessage(error: unknown, fallback: string = GENERIC_FAILURE): string {
  return readGraphqlIssues(error, fallback)[0].message;
}

/** The compendium list's filter an IN_USE refusal carries for the entries holding the row; `undefined` for any other failure. */
export function heldByOf(error: unknown): HeldBy | undefined {
  if (!(error instanceof GraphQLClientError)) return undefined;
  const extensions = error.errors?.[0]?.extensions as
    { code?: string; heldBy?: HeldBy } | undefined;
  return extensions?.code === 'IN_USE' ? extensions.heldBy : undefined;
}

/** Answers whether it set any error (claude-docs/modules.md, "Placing server issues on a form"). */
export function placeServerIssues<Name extends string>(
  error: unknown,
  setError: (name: Name | 'root', error: ErrorOption) => void,
  toField: (issue: ValidationIssue) => NoInfer<Name> | undefined | false,
  fallback: string = GENERIC_FAILURE,
): boolean {
  let placed = false;
  const unplaced: string[] = [];
  for (const issue of readGraphqlIssues(error, fallback)) {
    const field = toField(issue);
    if (field === false) continue;
    if (field === undefined) {
      // Each distinct message once: a rule the schema and the service both state (a step that
      // is not the spell's) would otherwise print twice, run together.
      if (!unplaced.includes(issue.message)) unplaced.push(issue.message);
    } else {
      setError(field, { type: 'server', message: issue.message });
      placed = true;
    }
  }
  if (unplaced.length > 0) {
    setError('root', { type: 'server', message: unplaced.join(' ') });
    placed = true;
  }
  return placed;
}

/** The server's message for the input `name`, or undefined where the refusal sits beside another input or is an alert. */
export function fieldMessage(failure: Failure, name: string): string | undefined {
  return failure.field?.name === name ? failure.field.message : undefined;
}
