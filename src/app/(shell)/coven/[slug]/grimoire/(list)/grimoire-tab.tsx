import { covenPath } from '@/lib/coven-path';
import {
  correspondencePickKey,
  correspondencePickLabel,
  parseCorrespondencePick,
} from '@/lib/correspondence-picks';
import type { Route } from 'next';
import { lookHrefOf } from '@/components/GrimoireList/recipe-href';
import type { ReactElement } from 'react';
import { readCategories, readDeities } from '@/app/compendium-reads';
import GrimoireList from '@/components/GrimoireList';
import Notice from '@/components/Notice';
import DetailsDialog from '@/components/IngredientEntry/details-dialog';
import { deletedHrefOf as deletedHrefFor } from '@/components/SpellRecipe/deleted-href';
import SpellRecipeBody from '@/components/SpellRecipe/body';
import SpellLookDialog from '@/components/SpellRecipe/look-dialog';
import SpellDialog from '@/components/SpellBuilder/spell-dialog';
import { GRIMOIRE_PARAMS, VISIBILITIES, VISIBILITY_LABELS } from '@/components/GrimoireList/params';
import type { GrimoireFacets, GrimoireListFilter } from '@/components/GrimoireList/types';
import { NEW, opensNewSpell } from '@/components/AppShell/add-href';
import { single } from '@/lib/search-params';
import { pagerHrefs, withParam } from '@/lib/list-href';
import { readPageCursors } from '@/lib/numbered-page';
import { requireCovenMembership } from '@/lib/request-session';
import { isRowId } from '@/lib/validation';
import { viewerOf } from '@/lib/viewer';
import { covenAccessOf } from '@/lib/coven-access';
import {
  readEditedSpell,
  readGrimoire,
  readGrimoireCategoryCounts,
  readGrimoireFacetCounts,
  readLookedSpell,
} from './reads';
import type { GrimoireTabProps } from './types';
import { readViewedEntry } from '../../ingredients/reads';
import { viewedDetailsOf } from '../../ingredients/viewed-details';

// One grimoire tab, Spells or Drafts. Per request, never cached (rule 6). A function, not a component, so a test awaits
// each page whole. Dialogs: claude-docs/design-decisions/grimoire.md, "The spell builder is a modal".
const editHrefOf = (closeHref: Route, id: string): Route => withParam(closeHref, 'edit', id);

/**
 * Each correspondence by its row ("Element: Fire"; a linked deity's row carries its own "Deity: Hecate (Greek)").
 * A pick the counts lack is offered at 0, compared trimmed and ignoring capitals, labelled from the pick alone.
 */
function correspondenceChoices(
  picked: readonly string[],
  found: readonly { value: string; count: number; label?: string }[],
  deityNames: ReadonlyMap<string, string>,
) {
  const held = new Set(found.map(({ value }) => correspondencePickKey(value)));
  return [
    ...found.map(({ value, count, label }) => ({
      value,
      label: label ? `Deity: ${label}` : correspondencePickLabel(value),
      count,
    })),
    ...picked
      .filter((value) => !held.has(correspondencePickKey(value)))
      .map((value) => ({ value, label: correspondencePickLabel(value, deityNames), count: 0 })),
  ];
}

/** The compendium's name for each picked linked deity no spell holds, read (cached) only when there is one. */
async function unheldDeityNames(
  picked: readonly string[],
  found: readonly { value: string }[],
): Promise<ReadonlyMap<string, string>> {
  const held = new Set(found.map(({ value }) => correspondencePickKey(value)));
  const wanted = picked.some(
    (pick) =>
      parseCorrespondencePick(pick)?.kind === 'deityLink' && !held.has(correspondencePickKey(pick)),
  );
  if (!wanted) return new Map();
  const deities = await readDeities();
  return new Map(deities.map(({ slug, name, tradition }) => [slug, `${name} (${tradition})`]));
}

/**
 * The five facets' choices from their counts. A picked moon phase or day no spell holds is still
 * offered at 0 and keeps its chip; Visibility is the fixed pair, always shown.
 */
function facetsOf(
  filter: GrimoireListFilter,
  counts: Awaited<ReturnType<typeof readGrimoireFacetCounts>>,
  deityNames: ReadonlyMap<string, string>,
): GrimoireFacets {
  const texts = (picked: readonly string[], found: readonly { value: string; count: number }[]) => {
    const held = new Set(found.map(({ value }) => value.toLowerCase()));
    return [
      ...found.map(({ value, count }) => ({ value, label: value, count })),
      ...picked
        .filter((value) => !held.has(value.toLowerCase()))
        .map((value) => ({ value, label: value, count: 0 })),
    ];
  };
  const visible = new Map(counts.visibilities.map(({ value, count }) => [value, count]));
  return {
    moonPhases: texts(filter.moonPhases, counts.moonPhases),
    daysOfWeek: texts(filter.daysOfWeek, counts.daysOfWeek),
    visibilities: VISIBILITIES.map((value) => ({
      value,
      label: VISIBILITY_LABELS[value],
      count: visible.get(value) ?? 0,
    })),
    // A pick no spell holds under the other filters stays offered at 0, so its chip stays.
    correspondences: correspondenceChoices(
      filter.correspondences,
      counts.correspondences ?? [],
      deityNames,
    ),
    makers: counts.makers,
  };
}

export async function grimoireTab({
  params,
  searchParams,
  status,
  beneath,
}: GrimoireTabProps): Promise<ReactElement> {
  const { slug } = await params;
  const { workspace, membership } = await requireCovenMembership(slug);
  const query = await searchParams;
  const filter = GRIMOIRE_PARAMS.read(query);
  const { after, before } = readPageCursors(query);
  const path = covenPath(workspace.slug, 'grimoire', beneath);

  const categories = await readCategories();
  const lookups = { categories: new Map(categories.map(({ slug, id }) => [slug, id])) };
  const variables = JSON.stringify(GRIMOIRE_PARAMS.variables(filter, lookups));
  const [page, counts, facetCounts] = await Promise.all([
    readGrimoire(workspace.id, variables, status, after, before),
    readGrimoireCategoryCounts(workspace.id, variables, status),
    readGrimoireFacetCounts(workspace.id, variables, status),
  ]);
  const counted = categories.map((category) => ({
    ...category,
    count: counts.get(category.id) ?? 0,
  }));

  const facets = facetsOf(
    filter,
    facetCounts,
    await unheldDeityNames(filter.correspondences, facetCounts.correspondences ?? []),
  );

  const role = membership.role;
  const adding = query[NEW];
  const edit = adding === undefined ? query.edit : undefined;
  const spellId = typeof edit === 'string' && isRowId(edit) ? edit : undefined;
  const access = covenAccessOf(role);
  const {
    canCreateSpell: canCreate,
    canUpdateSpell: canUpdate,
    canDeleteSpell: canDelete,
  } = access;
  const closeHref = GRIMOIRE_PARAMS.href(path, filter, { after, before });
  // The members box searches the members (`member: read`), so it needs that as well as the right to
  // record, as the spell page's. The dialog reads the steps once opened, so the list reads none.
  const canRecord = access.canCreateWorking && access.canReadMembers;
  const recorder = canRecord
    ? { userId: membership.userId, name: (await viewerOf()).viewer.name }
    : undefined;
  const deletedHrefOf = (title: string | null): Route => deletedHrefFor(closeHref, title);
  const opened =
    opensNewSpell(single(adding) ?? null, workspace.slug) && canCreate
      ? {}
      : spellId && canUpdate
        ? await readEditedSpell(workspace.id, spellId).then((saved) => saved && { spell: saved })
        : undefined;

  const look = query.spell;
  const lookId =
    adding === undefined && opened === undefined && typeof look === 'string' && isRowId(look)
      ? look
      : undefined;
  const lookHref = lookId ? lookHrefOf(closeHref, lookId) : undefined;
  const looked =
    lookHref && lookId ? await readLookedSpell(workspace.id, lookHref, lookId) : undefined;
  const entryId = single(query.entry) || undefined;
  const viewed =
    entryId && looked && !('failed' in looked)
      ? await readViewedEntry(membership, entryId)
      : undefined;

  const deleted = single(query.deleted)?.trim();

  return (
    <>
      {deleted && (
        <Notice kind="success" className="page-frame__notice">
          <strong>{deleted}</strong> was deleted.
        </Notice>
      )}
      <GrimoireList
        path={path}
        workspaceId={workspace.id}
        covenSlug={workspace.slug}
        status={status}
        spells={page.spells.map((spell) => ({
          ...spell,
          lookHref: lookHrefOf(closeHref, spell.id),
          ...(canUpdate && { editHref: editHrefOf(closeHref, spell.id) }),
          ...(recorder &&
            spell.status === 'complete' && {
              recordWorking: { workspaceId: workspace.id, recorder },
            }),
          ...((canCreate || canDelete) && {
            more: {
              workspaceId: workspace.id,
              covenSlug: workspace.slug,
              deletedHref: deletedHrefOf(spell.title),
              canDuplicate: canCreate,
              canDelete,
            },
          }),
        }))}
        filter={filter}
        categories={counted}
        facets={facets}
        position={page.position}
        cursor={{ after, before }}
        total={page.totalCount}
        canCreate={canCreate}
        {...pagerHrefs(page.pageInfo, (cursor) =>
          GRIMOIRE_PARAMS.href(path, filter, { ...cursor }),
        )}
      />
      <SpellDialog
        workspaceId={workspace.id}
        covenSlug={workspace.slug}
        covenName={workspace.name}
        closeHref={closeHref}
        opened={opened}
        canCreate={canCreate}
        canDelete={canDelete}
        canDuplicate={canCreate}
        userId={membership.userId}
      />
      <SpellLookDialog
        closeHref={closeHref}
        failed={looked !== undefined && 'failed' in looked}
        opened={
          looked && !('failed' in looked)
            ? {
                title: looked.spell.title,
                status: looked.spell.status,
                visibility: looked.spell.visibility,
                lastEdit: looked.recipe.lastEdit,
                recipeHref: covenPath(workspace.slug, 'grimoire', looked.spell.id),
                ...(canUpdate && { editHref: editHrefOf(closeHref, looked.spell.id) }),
                children: (
                  <SpellRecipeBody
                    title={looked.spell.title}
                    intent={looked.spell.intent}
                    categories={looked.recipe.categories}
                    note={looked.spell.note}
                    jarDescription={looked.spell.jarDescription}
                    sealWaxColor={looked.spell.sealWaxColor}
                    moonPhase={looked.spell.moonPhase}
                    dayOfWeek={looked.spell.dayOfWeek}
                    steps={looked.recipe.steps}
                    level={3}
                  />
                ),
              }
            : undefined
        }
      />
      {lookHref && (
        <DetailsDialog
          closeHref={lookHref}
          opened={viewed && viewedDetailsOf(viewed, workspace.slug)}
        />
      )}
    </>
  );
}
