import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { API_ROUTE_FOLDERS } from '@/lib/security-headers';
import { fromRoot } from '../support/paths';

// The strict API policy goes on the listed route folders only, so an address no route handles keeps the
// not-found page's styles; a new folder left off the list would answer without the policy.

describe('the API route folders the strict policy covers', () => {
  const folders = readdirSync(fromRoot('src/app/api'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  it('lists every folder under src/app/api/, and only those', () => {
    // Precondition: the scan found the API folders.
    expect(folders).toEqual(expect.arrayContaining(['graphql', 'auth']));

    expect(folders.filter((folder) => !API_ROUTE_FOLDERS.includes(folder))).toEqual([]);
    expect(API_ROUTE_FOLDERS.filter((folder) => !folders.includes(folder))).toEqual([]);
  });
});
