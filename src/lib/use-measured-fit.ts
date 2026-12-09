'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MeasuredFitOptions } from './types';

// How many of a row's items fit, measured rather than by a media query so it follows the text size
// (claude-docs/components/section-nav.md, "What is measured").

export function useMeasuredFit<Natural>({
  ref,
  enabled = true,
  measure,
  choose,
  stale,
  watch,
  fallback,
  resetKey,
}: MeasuredFitOptions<Natural>): number | null {
  const [fit, setFit] = useState<number | null>(null);
  const natural = useRef<Natural | null>(null);

  // Turned on, or the key changed: measured afresh, the answer reset while rendering as React asks of state derived
  // from a prop.
  const [seen, setSeen] = useState({ enabled, resetKey });
  if (seen.enabled !== enabled || !Object.is(seen.resetKey, resetKey)) {
    setSeen({ enabled, resetKey });
    setFit(null);
  }

  // The latest callbacks, read by the effects without re-running them on every render.
  const latest = useRef({ measure, choose, stale, watch, fallback });
  useLayoutEffect(() => {
    latest.current = { measure, choose, stale, watch, fallback };
  });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || fit !== null || !element) return;
    const { measure: read, choose: pick, fallback: otherwise } = latest.current;
    natural.current = read(element);
    setFit(natural.current ? pick(natural.current, element) : otherwise);
  }, [enabled, fit, ref]);

  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof ResizeObserver === 'undefined') return;
    const refit = (): void => {
      const known = natural.current;
      if (!known) return;
      const { choose: pick, stale: outdated } = latest.current;
      setFit(outdated?.(known, element) ? null : pick(known, element));
    };
    const observer = new ResizeObserver(refit);
    observer.observe(element);
    for (const each of latest.current.watch?.(element) ?? []) observer.observe(each);
    // Web fonts arriving change every width.
    let current = true;
    void document.fonts?.ready.then(() => {
      if (current) setFit(null);
    });
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [enabled, ref]);

  return enabled ? fit : null;
}
