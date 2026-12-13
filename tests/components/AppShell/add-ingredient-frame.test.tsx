import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShellViewer, ShellWorkspace } from '@/lib/types';
import { statusRegion } from '../../support/click-feedback';

// Add Ingredient opens its frame, named and holding a loading status, before the form's code arrives, so a
// press answers at once on a slow device; focus and Escape behave as they did when the form came with the
// frame (claude-docs/components/modal.md, "Add Ingredient").

const pathname = vi.fn<() => string>();
vi.mock('next/navigation', async () => ({
  ...(await import('../../support/next-navigation')),
  usePathname: () => pathname(),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
// The form is tested on its own: a stand-in with a first field to take the focus.
vi.mock('@/components/IngredientForm', () => ({
  default: () => (
    <form aria-label="Ingredient Form">
      <label>
        Name <input name="name" />
      </label>
    </form>
  ),
}));

const { default: AddIngredientButton } =
  await import('@/components/AppShell/add-ingredient-button');
const { StatusRegionProvider } = await import('@/components/ClickFeedback/status-region');

const MEMBER: ShellViewer = {
  name: 'Fixture Member',
  canCurate: false,
  canCreate: false,
  verified: true,
  pendingInvitations: 0,
  assignedSupport: 0,
  waitingSupport: 0,
};
const FIXTURE: ShellWorkspace = {
  id: 'id-fixture-coven',
  slug: 'fixture-coven',
  name: 'Fixture Coven',
  canReadMembers: true,
  canInvite: false,
  canWrite: true,
  paused: null,
};
const DIALOG = 'Add Ingredient to Fixture Coven';

let sync = () => {};
// Under the region the root layout draws, which the open dialog holds.
const button = () => (
  <StatusRegionProvider>
    <AddIngredientButton viewer={MEMBER} workspaces={[FIXTURE]} />
  </StatusRegionProvider>
);
const draw = () => {
  const view = render(button());
  sync = () => view.rerender(button());
};
// The dialog opens by `?new` through the history API, which the test follows by drawing again.
const open = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add Ingredient' }));
  sync();
};

beforeEach(() => {
  pathname.mockReturnValue('/coven/fixture-coven');
  window.history.replaceState(null, '', '/coven/fixture-coven');
});

describe('AddIngredientButton opening its dialog', () => {
  it('shows the named frame over a loading status first, then the form, the focus on its first field', async () => {
    draw();
    open();

    const dialog = screen.getByRole('dialog', { name: DIALOG });
    expect(statusRegion(dialog)).toHaveTextContent('Loading');
    expect(within(dialog).queryByRole('textbox', { name: 'Name' })).toBeNull();

    const name = await within(dialog).findByRole('textbox', { name: 'Name' });
    // The same dialog, filled: the frame was not drawn again around the form.
    expect(screen.getByRole('dialog', { name: DIALOG })).toBe(dialog);
    await waitFor(() => expect(statusRegion(dialog)).not.toHaveTextContent('Loading'));
    await waitFor(() => expect(name).toHaveFocus());
  });

  it('closes on Escape while the form is still on its way, the focus back on Add Ingredient', async () => {
    draw();
    open();
    const dialog = screen.getByRole('dialog', { name: DIALOG });
    // Why the close could have waited on the form: it has not arrived.
    expect(statusRegion(dialog)).toHaveTextContent('Loading');

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => {
      sync();
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    expect(window.location.search).toBe('');
    expect(screen.getByRole('button', { name: 'Add Ingredient' })).toHaveFocus();
  });

  it('closes on Escape once the form has arrived, the focus back on Add Ingredient', async () => {
    draw();
    open();
    const dialog = screen.getByRole('dialog', { name: DIALOG });
    await within(dialog).findByRole('textbox', { name: 'Name' });

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => {
      sync();
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    expect(window.location.search).toBe('');
    expect(screen.getByRole('button', { name: 'Add Ingredient' })).toHaveFocus();
  });
});
