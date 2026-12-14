import {
  graphql,
  type GraphQLQuery,
  type GraphQLResponseBody,
  type GraphQLVariables,
} from 'msw/graphql';
import { HttpResponse } from 'msw/http';
import { maskError } from '@/graphql/errors';
import {
  AccessPaused,
  SecondFactorRequired,
  SessionNotFresh,
  Forbidden,
  InUse,
  NotFound,
  RateLimited,
  StaleWrite,
  ValidationError,
} from '@/lib/errors';
import { server } from './server';
import type { MockedError } from './types';

// Scoped to /api/graphql. No base handlers: an operation nothing has mocked
// falls through to setup-msw.ts's `onUnhandledFrame: 'error'`.
export const graphqlLink = graphql.link('/api/graphql');

export function mockGraphQLQuery<
  TData extends GraphQLQuery,
  TVariables extends GraphQLVariables = GraphQLVariables,
>(operationName: string, resolveData: (variables: TVariables) => TData) {
  server.use(
    graphqlLink.query<TData, TVariables>(operationName, ({ variables }) =>
      HttpResponse.json({ data: resolveData(variables) }),
    ),
  );
}

export function mockGraphQLMutation<
  TData extends GraphQLQuery,
  TVariables extends GraphQLVariables = GraphQLVariables,
>(operationName: string, resolveData: (variables: TVariables) => TData) {
  server.use(
    graphqlLink.mutation<TData, TVariables>(operationName, ({ variables }) =>
      HttpResponse.json({ data: resolveData(variables) }),
    ),
  );
}

/**
 * A mutation held unanswered until the returned function is called, for asserting what the page shows
 * while it is in flight. Call it before the test ends, or the open request stalls the tests after it.
 */
export function mockGraphQLPendingMutation<TData extends GraphQLQuery>(
  operationName: string,
  data: TData,
): () => void {
  let release = () => {};
  const answered = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    graphqlLink.mutation<TData>(operationName, async () => {
      await answered;
      return HttpResponse.json({ data });
    }),
  );
  return release;
}

function thrownFor({
  code,
  fieldErrors = [],
  currentRevision = 1,
  retryAfterSeconds = 60,
  pausedUntil = null,
  heldBy = {},
  message,
}: MockedError): Error {
  switch (code) {
    case 'VALIDATION':
      return new ValidationError(fieldErrors, message);
    case 'ACCESS_PAUSED':
      return new AccessPaused(pausedUntil, message);
    case 'SECOND_FACTOR_REQUIRED':
      return new SecondFactorRequired(message);
    case 'SESSION_NOT_FRESH':
      return new SessionNotFresh(message ?? 'An old sign-in.');
    case 'FORBIDDEN':
      return new Forbidden(message);
    case 'IN_USE':
      return new InUse(message ?? 'In use', heldBy);
    case 'NOT_FOUND':
      return new NotFound(message);
    case 'STALE_WRITE':
      return new StaleWrite(currentRevision, message);
    case 'RATE_LIMITED':
      return new RateLimited(retryAfterSeconds, message);
  }
}

/** `record` receives each refused request's variables, for a test that proves what was sent. */
export function mockGraphQLError<Variables extends GraphQLVariables = GraphQLVariables>(
  operationName: string,
  error: MockedError,
  record?: (variables: Variables) => void,
) {
  const body: GraphQLResponseBody<GraphQLQuery> = {
    errors: [maskError(thrownFor(error), 'Unexpected error.')],
    data: null,
  };
  const resolver = ({ variables }: { variables: GraphQLVariables }) => {
    record?.(variables as Variables);
    return HttpResponse.json<GraphQLResponseBody<GraphQLQuery>>(body);
  };
  server.use(
    graphqlLink.query(operationName, resolver),
    graphqlLink.mutation(operationName, resolver),
  );
}

/** The operation never reaches an answer: the fetch rejects, as it does offline. */
export function mockGraphQLNoAnswer(operationName: string) {
  const resolver = () => HttpResponse.error();
  server.use(
    graphqlLink.query(operationName, resolver),
    graphqlLink.mutation(operationName, resolver),
  );
}
