import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmQuestion } from '@/components/Modal/confirm-question';

// Only what the question adds to a refusal: the sentence for a rejection with no usable answer.

describe('ConfirmQuestion', () => {
  it('hands onRefused the sentence it is given when the action got no usable answer', async () => {
    const onRefused = vi.fn();
    render(
      <ConfirmQuestion
        question="Delete Testwort?"
        busy={false}
        onConfirm={() => Promise.reject(new TypeError('Failed to fetch'))}
        onKeep={() => undefined}
        onRefused={onRefused}
        fallback="The working was not deleted. Try again."
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await vi.waitFor(() =>
      expect(onRefused).toHaveBeenCalledWith(
        'The working was not deleted. Try again.',
        expect.any(TypeError),
      ),
    );
  });
});
