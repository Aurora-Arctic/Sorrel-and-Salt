// Reads a Content-Security-Policy value for the unit tests and the e2e specs alike.

/** The sources one directive of a policy names, or none when the policy lacks it. */
export function sourcesOf(policy: string | null | undefined, directive: string): string[] {
  const found = (policy ?? '')
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find(([name]) => name === directive);
  return found ? found.slice(1) : [];
}

/** The nonce the policy's `script-src` names, or undefined when it names none. */
export function nonceOf(policy: string | null | undefined): string | undefined {
  return sourcesOf(policy, 'script-src')
    .find((source) => source.startsWith("'nonce-"))
    ?.slice("'nonce-".length, -1);
}
