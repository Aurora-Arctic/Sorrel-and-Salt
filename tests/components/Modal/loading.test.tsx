import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import ModalLoading from '@/components/Modal/loading';

// A route modal's wait says "Loading" once, through the page's one status region, and draws no second status.

describe('ModalLoading', () => {
  it('leaves one status holding "Loading"', async () => {
    render(
      <StatusRegionProvider>
        <ModalLoading />
      </StatusRegionProvider>,
    );

    expect(await screen.findAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });
});
