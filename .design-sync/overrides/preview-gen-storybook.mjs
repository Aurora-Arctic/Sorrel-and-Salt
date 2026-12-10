// Fork of lib/preview-gen-storybook.mjs as a thin wrapper (reason in config.json libOverrides).
// (1) Every preview: a story's `parameters.nextjs.navigation` (pathname, query), merged meta then
// story as Storybook merges them, fills the contexts next/navigation's hooks read in the bundle
// (next-navigation.ts); Storybook's Next.js framework does this, compose() does not.
// (2) A preview for a story module that imports .storybook/mock-api also starts the fake fetch
// worker, applies `parameters.msw.handlers` and runs the story's (and meta's) `beforeEach` before
// it renders, as Storybook's msw loader does. compose() never runs beforeEach.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generatePreviewSource as base } from '../../.ds-sync/lib/preview-gen-storybook.mjs';

const NAV = `
function composeNav(S: any, key: string) {
  const Inner: any = compose(S, key);
  const meta: any = S.default ?? {};
  const st: any = S[key];
  const navOf = (p: any) => (p && p.nextjs && p.nextjs.navigation) || {};
  const nav: any = { ...navOf(meta.parameters), ...navOf(st && st.parameters) };
  if (!nav.pathname && !nav.query) return Inner;
  const g: any = (window as any).SorrelAndSalt ?? {};
  return function Navigated() {
    let el: any = React.createElement(Inner);
    if (nav.query && g.SearchParamsContext) el = React.createElement(g.SearchParamsContext.Provider, { value: new URLSearchParams(nav.query) }, el);
    if (nav.pathname && g.PathnameContext) el = React.createElement(g.PathnameContext.Provider, { value: nav.pathname }, el);
    return el;
  };
}
`;

const MOCKED = `
import { startMockWorker } from '@ds-stories/.storybook/mock-api';
function composeMocked(S: any, key: string) {
  const Inner: any = composeNav(S, key);
  const meta: any = S.default ?? {};
  const st: any = S[key];
  const hooks: any[] = ([] as any[]).concat(meta.beforeEach ?? [], (st && st.beforeEach) ?? []);
  return function Mocked() {
    const [ready, setReady] = React.useState(false);
    React.useEffect(() => {
      let off = false;
      (async () => {
        const w: any = await startMockWorker();
        // mswLoader's per-story parameters.msw.handlers (array or keyed object); one fake fetch serves a whole card.
        const ph: any = (st && st.parameters && st.parameters.msw && st.parameters.msw.handlers) ?? (meta.parameters && meta.parameters.msw && meta.parameters.msw.handlers);
        if (ph) w.use(...(Array.isArray(ph) ? ph : Object.values(ph).flat()).filter(Boolean));
        for (const h of hooks) await h({ msw: { use: (...a: any[]) => w.use(...a) }, args: { ...(meta.args ?? {}), ...((st && st.args) ?? {}) } });
        if (!off) setReady(true);
      })();
      return () => { off = true; };
    }, []);
    return ready ? React.createElement(Inner) : null;
  };
}
`;

export function generatePreviewSource(c, opts) {
  const src = base(c, opts);
  if (!src) return src;
  const files = new Set([c.storySrc, ...(c.storyIds ?? []).map((s) => s.storySrc)].filter(Boolean));
  const sources = [...files].map((f) => {
    try {
      return readFileSync(resolve(f), 'utf8');
    } catch {
      return '';
    }
  });
  const mocked = sources.some((s) => /mock-api/.test(s));
  // Only modules that set the navigation parameter, so no other preview's source changes.
  const navigated = sources.some((s) => /nextjs:\s*\{\s*navigation/.test(s));
  if (!mocked && !navigated) return src;
  const wrapper = mocked ? 'composeMocked' : 'composeNav';
  // A declaration, not a const: the exports above it call it while the module evaluates.
  const nav = navigated
    ? NAV
    : '\nfunction composeNav(S: any, key: string) { return compose(S, key); }\n';
  return (
    src.replace(/= (\/\* .*? \*\/ )compose\(/g, `= $1${wrapper}(`) + nav + (mocked ? MOCKED : '')
  );
}
