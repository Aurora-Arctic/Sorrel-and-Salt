import { describe, expect, it } from 'vitest';
import { readSource, sourceFiles } from '../support/repo-scan';

// Every `Session` comes from one builder, so no caller skips a rule it applies (claude-docs/auth/service-session.md, "The service-level session, and the three errors").

const BUILDER = 'src/lib/session-builder.ts';
const ROLE_PARSER = 'src/lib/session-role.ts';

const READS_ACCOUNT_ROLE = /\btoUserRole\(/;
const TYPED_AS_SESSION = /(?::\s*Session\s*=|\bas\s+Session\b|\bsatisfies\s+Session\b)/;

const sources = () =>
  sourceFiles({ under: 'src/' }).map((file) => ({ file, text: readSource(file) }));

describe('where a Session is built', () => {
  it('scans the source tree, and finds the builder reading the account role', () => {
    const files = sources();

    expect(files.length).toBeGreaterThan(100);
    expect(files.find(({ file }) => file === BUILDER)?.text).toMatch(READS_ACCOUNT_ROLE);
  });

  it('reads an account role into a site role in the builder alone', () => {
    const outside = sources()
      .filter(
        ({ file, text }) =>
          file !== BUILDER && file !== ROLE_PARSER && READS_ACCOUNT_ROLE.test(text),
      )
      .map(({ file }) => file);

    expect(outside).toEqual([]);
  });

  it('writes no value down as a Session outside the builder', () => {
    const typed = sources()
      .filter(({ file, text }) => file !== BUILDER && TYPED_AS_SESSION.test(text))
      .map(({ file }) => file);

    expect(typed).toEqual([]);
  });
});
