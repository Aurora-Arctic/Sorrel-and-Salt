import type { KeptCitation, SeedCompendiumReport } from './types';
// What one compendium seed run did, entry by entry; `scripts/db-seed.ts` prints it and exits 1 when anything
// was refused.

export function emptyReport(): SeedCompendiumReport {
  return {
    inserted: 0,
    hidden: 0,
    skipped: 0,
    edited: [],
    updated: [],
    pending: [],
    retired: [],
    adopted: [],
    refused: [],
    kept: [],
  };
}

/** Whether the run should exit 1: a refused entry is the one outcome that is an error. */
export function hasRefusals(report: SeedCompendiumReport): boolean {
  return report.refused.length > 0;
}

/**
 * The run's lines: one per `UPDATED`, `PENDING`, `RETIRED`, `REFUSED` and edited-on-the-site `KEPT` entry (all but `UPDATED` and `RETIRED` followed by the fields that differ), one per `KEPT` citation or source and a totals line.
 * `ADOPTED` lines print only under `adopt`, which the deploy passes and `db:seed:compendium -- --adopt --dry-run` previews.
 */
export function formatReport(
  report: SeedCompendiumReport,
  { adopt = false }: { adopt?: boolean } = {},
): string {
  const lines: string[] = [];
  for (const where of report.updated) lines.push(`UPDATED ${where}`);
  for (const { where, differs } of report.edited) {
    lines.push(`KEPT ${where} (edited on the site)`);
    lines.push(`  differs: ${differs.join(', ')}`);
  }
  for (const { where, differs } of report.pending) {
    lines.push(`PENDING ${where}`);
    if (differs.length > 0) lines.push(`  differs: ${differs.join(', ')}`);
  }
  for (const where of report.retired) lines.push(`RETIRED ${where}`);
  if (adopt) {
    for (const { where, differs } of report.adopted) {
      lines.push(`ADOPTED ${where}`);
      if (differs.length > 0) lines.push(`  differs: ${differs.join(', ')}`);
    }
  }
  for (const { where, reason, differs } of report.refused) {
    lines.push(`REFUSED ${where}: ${reason}`);
    if (differs.length > 0) lines.push(`  differs: ${differs.join(', ')}`);
  }
  lines.push(...keptLines(report.kept));
  lines.push(
    `inserted ${report.inserted}, hidden ${report.hidden}, skipped ${report.skipped}, edited ${report.edited.length}, updated ${report.updated.length}, pending ${report.pending.length}, retired ${report.retired.length}, adopted ${report.adopted.length}, refused ${report.refused.length}`,
  );
  return lines.join('\n');
}

/** Two lines per `KEPT` citation or source: which, and what the file or list says differently. Never an error: no run exits 1 for one. */
export function keptLines(kept: readonly KeptCitation[]): string[] {
  return kept.flatMap(({ where, source, differs }) => [
    `KEPT ${where === null ? source : `${where}: ${source}`} (edited on the site)`,
    `  differs: ${differs.join(', ')}`,
  ]);
}
