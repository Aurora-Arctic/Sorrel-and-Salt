import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { useGuardedAction } from '@/components/ClickFeedback/use-guarded-action';

// Only what the hook adds to the click feedback: the sentence for a throw with no usable answer.

function Control({ fallback }: { fallback: string }): ReactElement {
  const { anchorRef, run, feedback } = useGuardedAction({
    name: 'Accept',
    fallback,
    action: () => Promise.reject(new TypeError('Failed to fetch')),
  });
  return (
    <>
      <button ref={anchorRef} type="button" onClick={() => void run()}>
        Accept
      </button>
      {feedback}
    </>
  );
}

describe('useGuardedAction', () => {
  it('reports the sentence it is given when the action got no usable answer', async () => {
    render(<Control fallback="The invitation was not accepted. Try again." />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The invitation was not accepted. Try again.',
    );
  });
});
