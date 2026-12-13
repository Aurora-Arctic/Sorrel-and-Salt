import 'server-only';
import { headers } from 'next/headers';

const NONCE_SOURCE = /'nonce-([^']+)'/;

/** The nonce a policy's `script-src` names, or undefined when it names none. */
export function nonceFromPolicy(policy: string | null): string | undefined {
  const scripts = policy?.split(';').find((part) => part.trim().startsWith('script-src'));
  return scripts ? NONCE_SOURCE.exec(scripts)?.[1] : undefined;
}

/**
 * The nonce the proxy made for this request, for an inline script a component writes itself (Next stamps its own).
 * Reading the request's headers makes the page render per request, which a nonce needs
 * (claude-docs/security-headers.md, "The nonce").
 */
export async function pageNonce(): Promise<string | undefined> {
  return nonceFromPolicy((await headers()).get('content-security-policy'));
}
