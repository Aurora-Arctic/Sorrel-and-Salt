/** A dotenv-style file, as `vercel pull` writes one, holding `pull`'s keys and values. */
export const envFileText = (pull: Record<string, string>) =>
  Object.entries(pull)
    .map(([key, value]) => `${key}="${value}"`)
    .join('\n') + '\n';

/** The value a dotenv-style file gives `key`, quotes removed; undefined when the file has no line for it. */
export function valueIn(text: string, key: string): string | undefined {
  const line = text
    .split('\n')
    .reverse()
    .find((candidate) => candidate.startsWith(`${key}=`));
  return line?.slice(key.length + 1).replace(/^"(.*)"$/, '$1');
}

/** The log lines a person reads: GitHub consumes `::add-mask::` commands rather than printing them. */
export const readableLog = (log: string) =>
  log
    .split('\n')
    .filter((line) => !line.startsWith('::add-mask::'))
    .join('\n');

/** One Neon database: its role, its database name, and its endpoint with the pooler suffix taken off. */
export function database(url: string | undefined) {
  const parsed = new URL(url ?? 'postgresql://unset@unset/unset');
  return {
    user: parsed.username,
    name: parsed.pathname,
    endpoint: parsed.hostname.replace(/-pooler(?=\.)/, ''),
  };
}
