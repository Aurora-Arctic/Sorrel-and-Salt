import { screen, within } from '@testing-library/react';

// Once an autosave has given up, the save line is the alert holding Retry; any other alert is the form's own.

const holdsRetry = (alert: HTMLElement): boolean =>
  within(alert).queryByRole('button', { name: 'Retry' }) !== null;

/** The save line that says the save failed, or undefined while no save has failed. */
export const saveLine = (): HTMLElement | undefined =>
  screen.queryAllByRole('alert').find(holdsRetry);

/** Every alert but the failed save line. */
export const formAlerts = (): HTMLElement[] =>
  screen.queryAllByRole('alert').filter((alert) => !holdsRetry(alert));
