import type { Locator } from '@playwright/test';
import { chooseChip } from './stories/coven-ingredients';

/** Picks a mode in a keeper support dialog's Send As chip. The dialog opens on Internal Note. */
export async function sendAs(dialog: Locator, mode: 'Reply' | 'Internal Note'): Promise<void> {
  await chooseChip(dialog.getByRole('group', { name: 'Send As' }), mode);
}
