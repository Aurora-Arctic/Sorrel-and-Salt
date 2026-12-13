import type { GraphQLFormattedError } from 'graphql';

export type GraphQLBody<TResult> = {
  data?: TResult | null;
  errors?: readonly GraphQLFormattedError[];
};
