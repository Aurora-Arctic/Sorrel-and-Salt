import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ReadFailure from '@/components/IngredientForm/read-failure';

describe('ReadFailure', () => {
  it('says the sentence it is given when the read got no usable answer', () => {
    render(
      <ReadFailure
        error={new TypeError('Failed to fetch')}
        onRetry={() => undefined}
        fallback="The ingredient was not loaded. Try again."
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The ingredient was not loaded. Try again.',
    );
  });
});
