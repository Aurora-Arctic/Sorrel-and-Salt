import { describe, expect, it } from 'vitest';
import { fieldsRefused, GraphQLClientError } from '@/lib/graphql-client-error';
import { shouldRetry } from '@/lib/graphql-client';

// The one refusal the ingredient form and the spell builder throw when the browser's own check refuses a save.

describe('fieldsRefused', () => {
  it('is a validation refusal, which the client does not retry', () => {
    const error = fieldsRefused();

    expect(error).toBeInstanceOf(GraphQLClientError);
    expect(error.status).toBe(400);
    expect(error.errors?.[0]?.extensions?.code).toBe('VALIDATION');
    expect(shouldRetry(0, error)).toBe(false);
  });
});
