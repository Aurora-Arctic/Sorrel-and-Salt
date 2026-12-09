const VARIABLE = 'DEV_EXTRA_ORIGIN';

/**
 * The one extra origin `next dev` answers at, from `DEV_EXTRA_ORIGIN`, or `undefined` when it is unset or the
 * server is not `next dev`. @throws {Error} naming the variable when its value is not a plain http or https origin.
 */
export function devExtraOrigin(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const value = env.DEV_EXTRA_ORIGIN;
  if (env.NODE_ENV !== 'development' || !value) return undefined;

  const refuse = () =>
    new Error(
      `${VARIABLE} must be a plain http or https origin such as https://host.example.ts.net:8001, got "${value}"`,
    );
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw refuse();
  }
  // `new URL` drops an empty `?` or `#`, so the text is checked too.
  const plain =
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    !url.username &&
    !url.password &&
    url.pathname === '/' &&
    !/[?#]/.test(value);
  if (!plain) throw refuse();
  return url.origin;
}
