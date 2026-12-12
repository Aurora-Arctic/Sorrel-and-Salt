import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useNameField } from '@/components/Field/use-name-field';

// Only what the hook adds: the sentence its caller names for a write with no usable answer.

describe('useNameField', () => {
  it('alerts the sentence its caller names when the write got no usable answer', () => {
    const { result } = renderHook(() =>
      useNameField('Testwort', undefined, 'The coven was not renamed. Try again.'),
    );

    act(() => result.current.fail(new TypeError('Failed to fetch')));

    expect(result.current.alert).toBe('The coven was not renamed. Try again.');
    expect(result.current.fieldError).toBeUndefined();
  });
});
