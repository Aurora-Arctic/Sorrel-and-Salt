/**
 * The one extra origin `next dev` answers at, from `DEV_EXTRA_ORIGIN`, or `undefined` when it is unset or the
 * server is not `next dev`. @throws {Error} naming the variable when its value is not a plain http or https origin.
 */
export function devExtraOrigin(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  void env;
  throw new Error('not implemented');
}
