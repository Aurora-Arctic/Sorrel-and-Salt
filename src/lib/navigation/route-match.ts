import { skeletons } from '../../app/skeletons';
import { matchPattern } from './match-pattern';
import type { RouteMatch } from './types';

export type { RouteMatch };

const PATTERNS = Object.keys(skeletons);

/** Which registered page an address opens, or null when none does. */
export function matchRoute(href: string): RouteMatch | null {
  return matchPattern(PATTERNS, href);
}
