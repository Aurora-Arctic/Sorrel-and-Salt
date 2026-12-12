import { fireEvent } from '@testing-library/react';
import { expect } from 'vitest';
import { characterCountText } from '@/components/Field/character-count';
import { textOf } from './input-caps';

/**
 * Fills `control` to nine tenths of `limit`, past the three quarters a count waits for, and expects the
 * control to be described by the count its field shows for that length under that limit. `fill` puts the
 * text in a control a change event cannot fill, such as the rich text editor; one that settles later
 * returns a promise, and so does the check.
 */
export function expectCountNearLimit(
  control: HTMLElement,
  limit: number,
  fill?: (text: string) => void,
): void;
export function expectCountNearLimit(
  control: HTMLElement,
  limit: number,
  fill: (text: string) => Promise<void>,
): Promise<void>;
export function expectCountNearLimit(
  control: HTMLElement,
  limit: number,
  fill: (text: string) => void | Promise<void> = (text) => {
    fireEvent.change(control, { target: { value: text } });
  },
): void | Promise<void> {
  const length = Math.ceil(limit * 0.9);
  const count = characterCountText(length, limit);
  // Empty would match any description, so the expectation below would pass with no count drawn.
  expect(count).not.toBe('');

  const check = (): void => {
    expect(control).toHaveAccessibleDescription(expect.stringContaining(count));
  };
  const filled = fill(textOf(length));
  // `act` hands back a thenable, not a Promise, so this asks for a `then` rather than the class.
  return filled ? Promise.resolve(filled).then(check) : check();
}
