import { capitalise, fold } from './text';
import type { CorrespondencePick } from './types';

/** The five kinds of correspondence a spell can be found by, each the word before the colon of a pick. */
export const CORRESPONDENCE_KINDS = [
  'element',
  'celestialBody',
  'zodiacSign',
  'color',
  'deity',
] as const;

export type CorrespondenceKind = (typeof CORRESPONDENCE_KINDS)[number];

/** The kind as the Correspondences picker words it, ahead of the value: "Element: Fire". */
const KIND_LABELS: Record<CorrespondenceKind, string> = {
  element: 'Element',
  celestialBody: 'Celestial Body',
  zodiacSign: 'Zodiac Sign',
  color: 'Colour',
  deity: 'Deity',
};

/** A pick is `<kind>:<value>`; one of an unknown kind, or with a blank value, is no pick. */
export function parseCorrespondencePick(pick: string): CorrespondencePick | undefined {
  const colon = pick.indexOf(':');
  if (colon < 0) return undefined;
  const kind = pick.slice(0, colon).trim();
  const value = pick.slice(colon + 1).trim();
  if (!value || !(CORRESPONDENCE_KINDS as readonly string[]).includes(kind)) return undefined;
  return { kind: kind as CorrespondenceKind, value };
}

/** The address's picks: repeats (trimmed, ignoring capitals) and unreadable ones dropped, the rest as written. */
export function readCorrespondencePicks(picks: readonly string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const pick of picks) {
    const parsed = parseCorrespondencePick(pick);
    if (!parsed) continue;
    const key = correspondencePickKey(pick);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(`${parsed.kind}:${parsed.value}`);
  }
  return kept;
}

/** How a pick reads in the picker: "Element: Fire". */
export function correspondencePickLabel(pick: string): string {
  const parsed = parseCorrespondencePick(pick);
  return parsed ? `${KIND_LABELS[parsed.kind]}: ${capitalise(parsed.value)}` : pick;
}

/** What two picks of one value share, however each is spaced or capitalised. */
export function correspondencePickKey(pick: string): string {
  const parsed = parseCorrespondencePick(pick);
  return parsed ? `${parsed.kind}:${fold(parsed.value)}` : fold(pick);
}
