'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type MouseEvent, type ReactElement, useLayoutEffect, useRef } from 'react';
import { isAtPath } from '../../lib/at-path';
import { opensElsewhere } from '../../lib/opens-elsewhere';
import { pressFeedback } from '../../lib/press-feedback';
import { cappedCount, cappedWords } from '../FacetPanel/capped-count';
import { FacetCount } from '../FacetPanel/facet-count';
import { useTabSwitch } from './tab-switch';
import type { TabLinksProps } from './types';

// The tabs' links: a client part because only `usePathname()` knows which tab is open. Pressing another tab navigates through the
// tab switch, and the sliding pill and scrolling are described in claude-docs/components/tabbed-page.md, "The sliding pill".
const TabLinks = ({ tabs, open: openTab }: TabLinksProps): ReactElement => {
  const pathname = usePathname();
  const { pending, target, go } = useTabSwitch();
  const track = useRef<HTMLUListElement>(null);
  const pill = useRef<HTMLLIElement>(null);
  // The open tab is `open` when given, else the longest matching address: Drafts lies beneath
  // Spells, so both match.
  const openHref =
    openTab ??
    tabs
      .filter(({ href }) => isAtPath(pathname, href))
      .reduce<string | undefined>(
        (best, { href }) => (best === undefined || href.length > best.length ? href : best),
        undefined,
      );
  const pressedHref = pending ? target?.href : undefined;
  const marked = pressedHref ?? openHref;
  useLayoutEffect(() => {
    const row = track.current;
    const shape = pill.current;
    const link = [...(row?.querySelectorAll('a') ?? [])].find(
      (anchor) => anchor.getAttribute('href') === marked,
    );
    if (!row || !shape || !link) return;
    const place = () => {
      shape.style.width = `${link.offsetWidth}px`;
      shape.style.height = `${link.offsetHeight}px`;
      shape.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
      const box = row.getBoundingClientRect();
      const tab = link.getBoundingClientRect();
      // The row stays where it is while the tab shows; otherwise it moves only as far as brings the tab fully into view.
      const start = box.left + row.clientLeft;
      if (tab.right > start + row.clientWidth)
        row.scrollLeft += tab.right - (start + row.clientWidth);
      else if (tab.left < start) row.scrollLeft += tab.left - start;
      // Placed before the slide is switched on, so the first placing does not slide in from the row's start.
      if (!row.hasAttribute('data-sliding')) {
        void shape.offsetWidth;
        row.setAttribute('data-sliding', '');
      }
    };
    place();
    // Again whenever its tab or the track changes size, as a web font arriving or a phone turned
    // on its side widens it.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(row);
    observer.observe(link);
    return () => observer.disconnect();
  }, [marked]);
  // A fade at each edge where tabs are hidden (claude-docs/components/tabbed-page.md, "The fade cue"): the row's own attributes, read by its mask.
  useLayoutEffect(() => {
    const row = track.current;
    if (!row) return;
    const cue = () => {
      const hidden = row.scrollWidth - row.clientWidth;
      const at = Math.abs(row.scrollLeft);
      row.toggleAttribute('data-clip-start', hidden > 1 && at > 1);
      row.toggleAttribute('data-clip-end', hidden > 1 && at < hidden - 1);
    };
    cue();
    row.addEventListener('scroll', cue, { passive: true });
    if (typeof ResizeObserver === 'undefined') return () => row.removeEventListener('scroll', cue);
    const observer = new ResizeObserver(cue);
    observer.observe(row);
    return () => {
      row.removeEventListener('scroll', cue);
      observer.disconnect();
    };
  }, [tabs]);
  return (
    <ul ref={track} className="tabbed-page__row" aria-busy={pending || undefined}>
      <li ref={pill} className="tabbed-page__pill" aria-hidden="true" />
      {tabs.map((tab) => {
        const { href, label, count } = tab;
        const open = href === openHref;
        const press = (event: MouseEvent<HTMLAnchorElement>) => {
          if (pending) {
            event.preventDefault();
            return;
          }
          if (open || opensElsewhere(event)) return;
          event.preventDefault();
          go(tab);
        };
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={open ? 'page' : undefined}
              aria-disabled={pending || undefined}
              aria-busy={href === pressedHref || undefined}
              onClick={press}
              {...pressFeedback}
            >
              {label}
              {count !== undefined && (
                <>
                  <span aria-hidden="true">
                    <FacetCount count={cappedCount(count)} />
                  </span>
                  <span className="visually-hidden">, {cappedWords(count)}</span>
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
};

export default TabLinks;
