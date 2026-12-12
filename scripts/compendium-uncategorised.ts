#!/usr/bin/env node
// Lists the entry files that name no category on the entry or any form: the files the seed lands hidden
// (claude-docs/compendium/compendium-seed/README.md, "Shown or hidden").
// Usage: npm run compendium:uncategorised (claude-docs/commands.md)
import { COMPENDIUM_ROOT, loadCompendium } from '../src/db/seed/compendium/load.ts';
import { uncategorisedFiles } from '../src/db/seed/compendium/uncategorised.ts';

const loaded = loadCompendium(COMPENDIUM_ROOT);
const listed = uncategorisedFiles(loaded.files);
for (const { path, status } of listed) console.log(`${path}\t${status}`);
console.log(`total ${listed.length}`);
console.log(`approved ${listed.filter(({ status }) => status === 'approved').length}`);
if (loaded.issues.length > 0) {
  console.error(
    `The loader could not read ${loaded.issues.length} file(s):\n- ${loaded.issues.join('\n- ')}`,
  );
  process.exitCode = 1;
}
