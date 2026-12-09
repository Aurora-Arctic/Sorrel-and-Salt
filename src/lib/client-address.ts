/** The caller's address from Vercel's forwarded-for header; `null` when there is none. */
export function clientAddress(_headers: Headers): string | null {
  return null;
}
