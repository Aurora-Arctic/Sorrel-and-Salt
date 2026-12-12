import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import HelpShownSwitch from '@/components/HelpOutline/shown-switch';
import { mockGraphQLNoAnswer } from '../../support/msw/graphql';
import { NOT_DONE } from '../../support/failure-sentences';

// The help outline's shown switch, saving each press. What the switch does with a save is ShownSwitch's
// (tests/components/ShownSwitch/index.test.tsx); this file proves what the help row says when its save gets no answer.

function renderSwitch(shown: boolean): HTMLElement {
  render(<HelpShownSwitch id="h1" title="Fixture Article" shown={shown} />, {
    wrapper: StatusRegionProvider,
  });
  return screen.getByRole('switch', { name: 'Shown to Readers: Fixture Article' });
}

describe('HelpShownSwitch', () => {
  it('says the article was not shown when showing it got no answer', async () => {
    mockGraphQLNoAnswer('SetHelpArticleShown');
    const control = renderSwitch(false);

    fireEvent.click(control);

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_DONE.articleShown);
  });

  it('says the article was not hidden when hiding it got no answer', async () => {
    mockGraphQLNoAnswer('SetHelpArticleShown');
    const control = renderSwitch(true);

    fireEvent.click(control);

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_DONE.articleHidden);
  });
});
