import { describe, expect, it } from 'vitest';
import { blankStrings, lineAt, readSource, sourceFiles } from '../support/repo-scan';

// `page.pdf()` exists only in headless Chromium, WebKit ignores `forcedColors: 'active'`, and mobile
// WebKit has no `mouse.wheel`, so a spec that uses one fails in the audit projects instead of
// skipping there. The call needs a `test.skip` whose condition reads the project (`project`,
// `browserName` or `isMobile`) and gives a reason, in the test that makes the call, in a describe
// around it, in a `beforeEach`/`beforeAll` of either, or at the top of the file. A skip in a sibling
// test does not count. Layout assumptions a scan cannot see stay review only. There is no allowlist.

const ENGINE_CALLS = [/\.pdf\s*\(/, /\bforcedColors\s*:/, /\bmouse\.wheel\s*\(/];
const PROJECT_CONDITION = /\b(?:project|browserName|isMobile)\b/;
const HOOK_BEFORE = /test\.before(?:Each|All)\s*\(\s*(?:async\s*)?(?:\([^()]*\)|\w+)\s*=>\s*$/;

/** Strings blanked, then comments, so neither a quoted brace nor a commented call is read as code. */
const codeOf = (text: string): string =>
  blankStrings(text).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  );

/** Every `{ ... }` block as [open, close], plus the whole file as [-1, length]. */
function blocksOf(code: string): [number, number][] {
  const blocks: [number, number][] = [[-1, code.length]];
  const open: number[] = [];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '{') open.push(i);
    else if (code[i] === '}' && open.length > 0) blocks.push([open.pop()!, i]);
  }
  return blocks;
}

/** The innermost block holding `index`. */
const innermost = (blocks: [number, number][], index: number): [number, number] =>
  blocks
    .filter(([start, end]) => start < index && index < end)
    .reduce((inner, block) => (block[0] > inner[0] ? block : inner));

/** The arguments of the call whose `(` is at `paren`, split on top-level commas. */
function argumentsAt(code: string, paren: number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = paren + 1;
  for (let i = paren; i < code.length; i++) {
    const char = code[i];
    if ('([{'.includes(char)) depth++;
    else if (')]}'.includes(char)) {
      depth--;
      if (depth === 0) {
        parts.push(code.slice(start, i));
        break;
      }
    } else if (char === ',' && depth === 1) {
      parts.push(code.slice(start, i));
      start = i + 1;
    }
  }
  return parts.map((part) => part.trim()).filter((part) => part !== '');
}

/** The index of every `test.skip(` whose condition reads the project and which gives a reason. */
function projectSkips(code: string): number[] {
  return [...code.matchAll(/\btest\.skip\s*\(/g)]
    .filter((match) => {
      const args = argumentsAt(code, match.index + match[0].length - 1);
      return args.length >= 2 && PROJECT_CONDITION.test(args[0]);
    })
    .map((match) => match.index);
}

/** The 1-based line of each engine-specific call in a spec that no project skip covers. */
function unskippedEngineCalls(text: string): number[] {
  const code = codeOf(text);
  const blocks = blocksOf(code);
  // A skip covers the block it sits in, or, inside a `beforeEach`/`beforeAll`, the block around the hook.
  const covered = projectSkips(code).map((skip) => {
    const block = innermost(blocks, skip);
    return HOOK_BEFORE.test(code.slice(Math.max(0, block[0] - 200), block[0]))
      ? innermost(blocks, block[0])
      : block;
  });
  return ENGINE_CALLS.flatMap((call) =>
    [...code.matchAll(new RegExp(call.source, 'g'))].map((match) => match.index),
  )
    .filter((index) => !covered.some(([start, end]) => start < index && index < end))
    .map((index) => lineAt(text, index))
    .sort((a, b) => a - b);
}

describe('an e2e spec that needs desktop Chromium', () => {
  it('skips itself in the other projects, with the reason', () => {
    const specs = sourceFiles({ under: 'tests/e2e/', extension: /\.spec\.ts$/ });
    // Precondition: the scan reaches specs that make these calls, so an empty scan cannot pass.
    expect(
      specs.filter((spec) => ENGINE_CALLS.some((call) => call.test(readSource(spec)))).length,
    ).toBeGreaterThan(0);
    const offenders = specs.flatMap((spec) =>
      unskippedEngineCalls(readSource(spec)).map((line) => `${spec}:${line}`),
    );
    expect(offenders).toEqual([]);
  });

  it('flags an unskipped call, a skip elsewhere or off the project, and passes a covering skip', () => {
    expect(
      unskippedEngineCalls(`test('a', async ({ page }) => {
  await page.pdf();
});`),
    ).toEqual([2]);
    expect(
      unskippedEngineCalls(`test('a', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'page.pdf() is headless Chromium only');
  await page.pdf();
});`),
    ).toEqual([]);
    expect(
      unskippedEngineCalls(`test.describe('forced', () => {
  test.use({ forcedColors: 'active' });
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit ignores forcedColors');
  test('b', async () => {});
});`),
    ).toEqual([]);
    expect(
      unskippedEngineCalls(`test.describe('wheel', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'No mouse.wheel in mobile WebKit');
  });
  test('c', async ({ page }) => {
    await page.mouse.wheel(0, 100);
  });
});`),
    ).toEqual([]);
    expect(
      unskippedEngineCalls(`test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only');
test('d', async ({ page }) => { await page.pdf(); });`),
    ).toEqual([]);
    // A skip in a sibling test.
    expect(
      unskippedEngineCalls(`test('e', async ({ isMobile }) => {
  test.skip(isMobile, 'phone');
});
test('f', async ({ page }) => {
  await page.mouse.wheel(0, 100);
});`),
    ).toEqual([5]);
    // A skip whose condition is not the project, and one with no reason.
    expect(
      unskippedEngineCalls(`test('g', async ({ page, isMobile }) => {
  test.skip(!!process.env.CI, 'not on CI');
  test.skip(isMobile);
  await page.pdf();
});`),
    ).toEqual([4]);
    // A call in a comment or a string is not a call.
    expect(unskippedEngineCalls(`// await page.pdf();\nconst s = 'mouse.wheel(';`)).toEqual([]);
  });
});
