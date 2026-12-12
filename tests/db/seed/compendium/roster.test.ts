import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadCompendium } from '@/db/seed/compendium/load';
import { ingredientSlug } from '@/lib/slugify';
import { fromRoot } from '../../../support/paths';
import type { RosterRow } from './types';

const ROW = /^\|\s*\d+\s*\|/;

function rosterRows(markdown: string): RosterRow[] {
  return markdown
    .split('\n')
    .filter((line) => ROW.test(line))
    .map((line) => {
      const cells = line.split('|').map((cell) => cell.trim());
      const formal = cells[3].replace(/_/g, '').trim();
      return {
        number: cells[1],
        label: cells[2],
        formalName: formal === '—' || formal === '' ? undefined : formal,
      };
    });
}

// A genus row is written "Genus spp." on the roster and "Genus" in its entry file.
const formalKey = (name: string) =>
  name
    .replace(/\s+spp\.?$/i, '')
    .trim()
    .toLowerCase();

// The lead of a list item: "- 625 Bitumen: removed…", "- costus-dolomiaea-costus: …", "- Sarsaparilla (_Smilax_ spp.): …".
const leftOutLeads = (markdown: string) =>
  markdown
    .split('\n')
    .map((line) => line.match(/^\s*-\s+(.+?):\s/)?.[1])
    .filter((lead): lead is string => lead !== undefined)
    .map((lead) => lead.replace(/`/g, '').trim());

const plainLead = (lead: string) =>
  lead
    .replace(/\(.*?\)/g, '')
    .replace(/_/g, '')
    .trim()
    .toLowerCase();

const roster = rosterRows(
  readFileSync(fromRoot('claude-docs/compendium/compendium-seed/candidates.md'), 'utf8'),
);
const leads = leftOutLeads(readFileSync(fromRoot('compendium/left-out.md'), 'utf8'));
const approved = loadCompendium(fromRoot('compendium')).files.filter(
  (file) => file.status === 'approved',
);

const formalNames = new Set(
  approved.flatMap(({ entry }) => (entry.canonicalName ? [formalKey(entry.canonicalName)] : [])),
);
const labels = new Set(approved.map(({ entry }) => entry.name.toLowerCase()));

const hasFile = (row: RosterRow) =>
  (row.formalName !== undefined && formalNames.has(formalKey(row.formalName))) ||
  labels.has(row.label.toLowerCase());

const isLeftOut = (row: RosterRow) => {
  const slug = ingredientSlug(row.label, row.formalName?.replace(/\s+spp\.?$/i, ''));
  return leads.some(
    (lead) =>
      lead.startsWith(`${row.number} `) ||
      lead === slug ||
      lead.endsWith(`/${slug}`) ||
      plainLead(lead) === row.label.toLowerCase(),
  );
};

describe('the compendium roster', () => {
  it('is read: rows, approved files and left-out entries are all found', () => {
    expect(roster.length).toBeGreaterThan(0);
    expect(roster.every((row) => /^\d+$/.test(row.number) && row.label !== '')).toBe(true);
    expect(approved.length).toBeGreaterThan(0);
    expect(leads.length).toBeGreaterThan(0);
  });

  it('gives every row an approved entry file, or names it in left-out.md', () => {
    const unaccounted = roster
      .filter((row) => !hasFile(row) && !isLeftOut(row))
      .map((row) => `${row.number} ${row.label}${row.formalName ? ` (${row.formalName})` : ''}`);
    expect(unaccounted).toEqual([]);
  });
});
