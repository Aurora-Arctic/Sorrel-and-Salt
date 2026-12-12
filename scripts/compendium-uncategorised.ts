#!/usr/bin/env node
// Lists the entry files that name no category on the entry or any form: the files the seed lands hidden
// (claude-docs/compendium/compendium-seed/README.md, "Shown or hidden").
// Usage: npm run compendium:uncategorised (claude-docs/commands.md)
import { COMPENDIUM_ROOT, loadCompendium } from '../src/db/seed/compendium/load.ts';
import { uncategorisedFiles } from '../src/db/seed/compendium/uncategorised.ts';

const listed = uncategorisedFiles(loadCompendium(COMPENDIUM_ROOT).files);
for (const { path, status } of listed) console.log(`${path}\t${status}`);
console.log(`total ${listed.length}`);
console.log(`approved ${listed.filter(({ status }) => status === 'approved').length}`);
