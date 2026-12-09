/** The caller's address from Vercel's forwarded-for header; `null` when there is none. Other headers a client can set are never read. */
export function clientAddress(headers: Headers): string | null {
  return headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || null;
}
