/** Marks a deity pick that is a typed name, not a compendium slug. */
export const TYPED_PREFIX = 'typed:';

export const typedPick = (name: string): string => TYPED_PREFIX + name.trim();

/** The name inside a typed pick, trimmed, ignoring the prefix's capitals; `null` when the pick is not a typed one. */
export function typedPickName(pick: string): string | null {
  const text = pick.trim();
  return text.toLowerCase().startsWith(TYPED_PREFIX)
    ? text.slice(TYPED_PREFIX.length).trim()
    : null;
}
