'use client';

import type { Route } from 'next';
import { moonPhaseIcon } from '../MoonPhaseIcon/for-phase';
import FacetCombobox from '../FacetCombobox';
import CardDensitySwitch from '../CardDensitySwitch';
import { type ReactElement, useMemo } from 'react';
import { useFilterDraft } from '../FilterForm/use-filter-draft';

import { ChoiceChip } from '../FacetPanel/choice-chip';
import { stuckChoice } from '../FacetPanel/stuck-choice';
import { CategoryLine } from '../FacetPanel/category-line';
import { FacetShell } from '../FacetPanel/shell';
import { useApplyFilter } from '../FilterForm';
import { IngredientSearchForm } from '../IngredientSearch';
import { buildSearchSentence } from '../IngredientSearch/sentence';
import { useListNavigation } from '../ListFrame';
import SearchSentence from '../SearchSentence';
import { GRIMOIRE_PARAMS } from './params';
import { SPELL_LOOK_PLACE } from '../SpellCard';
import { lookHrefOf } from './recipe-href';
import { nounOf } from './noun';
import type { GrimoireFilterProps, GrimoireListFilter } from './types';
import type { Held } from './types';

// The grimoire's filter row, the compendium's (CompendiumList/filter.tsx) on the grimoire's parameters:
// the title search and the Filters (n) panel, holding the Categories line alone, applied in one soft
// navigation when it shuts. Spells and Drafts are two tabs, not a status filter (claude-docs/components/grimoire-list.md).

const heldOf = ({
  categories,
  categoryMode,
  moonPhases,
  daysOfWeek,
  visibility,
  makers,
  celestialBodies,
  zodiac,
  deities,
  elements,
  colors,
}: GrimoireListFilter): Held => ({
  categories,
  categoryMode,
  moonPhases,
  daysOfWeek,
  visibility,
  makers,
  celestialBodies,
  zodiac,
  deities,
  elements,
  colors,
});

const NONE: Held = {
  categories: [],
  categoryMode: 'all',
  moonPhases: [],
  daysOfWeek: [],
  visibility: '',
  makers: [],
  celestialBodies: [],
  zodiac: [],
  deities: [],
  elements: [],
  colors: [],
};

const hrefFor = (path: Route, filter: GrimoireListFilter, held: Held, query: string): Route =>
  GRIMOIRE_PARAMS.href(
    path,
    GRIMOIRE_PARAMS.changed(
      { ...filter, query },
      {
        categories: [...held.categories],
        // Below two categories the mode means nothing, so the address leaves it out.
        categoryMode: held.categories.length >= 2 ? held.categoryMode : 'all',
        moonPhases: [...held.moonPhases],
        daysOfWeek: [...held.daysOfWeek],
        visibility: held.visibility,
        makers: [...held.makers],
        celestialBodies: [...held.celestialBodies],
        zodiac: [...held.zodiac],
        deities: [...held.deities],
        elements: [...held.elements],
        colors: [...held.colors],
      },
    ),
  ) as Route;

const PanelCategories = ({
  path,
  filter,
  categories,
  facets,
  held,
  onHeld,
}: Pick<GrimoireFilterProps, 'path' | 'filter' | 'categories' | 'facets'> & {
  held: Held;
  onHeld: (next: Held) => void;
}): ReactElement => {
  const apply = useApplyFilter();
  const { pending } = useListNavigation();
  const changed = JSON.stringify(held) !== JSON.stringify(heldOf(filter));
  const visibilityChip = stuckChoice(facets.visibilities, 'spell shares the same visibility');
  const choices = useMemo(
    () =>
      categories.map(({ slug, name, group, count }) => ({
        value: slug,
        label: name,
        group,
        count,
      })),
    [categories],
  );
  return (
    <FacetShell
      count={
        held.categories.length +
        held.moonPhases.length +
        held.daysOfWeek.length +
        (held.visibility === '' ? 0 : 1) +
        held.makers.length +
        held.celestialBodies.length +
        held.zodiac.length +
        held.deities.length +
        held.elements.length +
        held.colors.length
      }
      clearHref={path}
      onApply={() => {
        if (changed) apply(hrefFor(path, filter, held, filter.query));
      }}
      onClear={() => {
        onHeld(NONE);
        apply(path);
      }}
    >
      <CategoryLine
        categories={choices}
        values={held.categories}
        mode={held.categoryMode}
        noun="a spell"
        loading={pending}
        onChange={(patch) => onHeld({ ...held, ...patch })}
      />
      <div className="facet-panel__line">
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Moon Phases"
            name="moonPhase"
            typeahead
            placeholder="Add a Phase"
            removeNoun="Moon Phase"
            loading={pending}
            choices={facets.moonPhases.map((choice) => ({
              ...choice,
              icon: moonPhaseIcon(choice.label),
            }))}
            values={held.moonPhases}
            onChange={(moonPhases) => onHeld({ ...held, moonPhases })}
          />
        </div>
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Days of the Week"
            name="dayOfWeek"
            typeahead
            placeholder="Add a Day"
            removeNoun="Day"
            loading={pending}
            choices={facets.daysOfWeek}
            values={held.daysOfWeek}
            onChange={(daysOfWeek) => onHeld({ ...held, daysOfWeek })}
          />
        </div>
      </div>
      <div className="facet-panel__line">
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Coven Members"
            name="maker"
            typeahead
            placeholder="Add a Member"
            removeNoun="Member"
            loading={pending}
            choices={facets.makers}
            values={held.makers}
            onChange={(makers) => onHeld({ ...held, makers })}
          />
        </div>
      </div>
      <div className="facet-panel__line">
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Celestial Bodies"
            name="celestialBodies"
            typeahead
            placeholder="Add a Body"
            removeNoun="Celestial Body"
            loading={pending}
            choices={facets.celestialBodies}
            values={held.celestialBodies}
            onChange={(celestialBodies) => onHeld({ ...held, celestialBodies })}
          />
        </div>
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Zodiac"
            name="zodiac"
            typeahead
            placeholder="Add a Sign"
            removeNoun="Sign"
            loading={pending}
            choices={facets.zodiac}
            values={held.zodiac}
            onChange={(zodiac) => onHeld({ ...held, zodiac })}
          />
        </div>
      </div>
      <div className="facet-panel__line">
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Deities"
            name="deities"
            typeahead
            placeholder="Add a Deity"
            removeNoun="Deity"
            loading={pending}
            choices={facets.deities}
            values={held.deities}
            onChange={(deities) => onHeld({ ...held, deities })}
          />
        </div>
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Elements"
            name="elements"
            typeahead
            placeholder="Add an Element"
            removeNoun="Element"
            loading={pending}
            choices={facets.elements}
            values={held.elements}
            onChange={(elements) => onHeld({ ...held, elements })}
          />
        </div>
      </div>
      <div className="facet-panel__line">
        <div className="facet-panel__grow">
          <FacetCombobox
            label="Colours"
            name="colors"
            typeahead
            placeholder="Add a Colour"
            removeNoun="Colour"
            loading={pending}
            choices={facets.colors}
            values={held.colors}
            onChange={(colors) => onHeld({ ...held, colors })}
          />
        </div>
      </div>
      <div className="facet-panel__line">
        <div className="facet-panel__quick">
          <ChoiceChip
            legend="Visibility"
            name="visibility"
            options={[
              { value: '', label: 'Any' },
              ...facets.visibilities.map(({ value, label, count }) => ({
                value: value as Held['visibility'],
                label,
                count,
              })),
            ]}
            // Drawn and placed as the compendium's Toxic is: both values always show, and with
            // either at zero every spell shares one visibility, so the chip rests on Any.
            value={visibilityChip.stuck ? '' : held.visibility}
            disabled={visibilityChip.stuck}
            chipHint={visibilityChip.hint}
            onChange={(visibility) => onHeld({ ...held, visibility })}
          />
        </div>
      </div>
    </FacetShell>
  );
};

const GrimoireFilterRow = ({
  path,
  workspaceId,
  cursor,
  status,
  filter,
  categories,
  facets,
}: Omit<GrimoireFilterProps, 'total'>): ReactElement => {
  // The panel as held: the filter shown until something in it is changed, and the filter
  // shown again whenever a new list arrives (Back, Apply, Clear All).
  const shown = heldOf(filter);
  const [held, setHeld] = useFilterDraft(shown);
  return (
    <IngredientSearchForm
      label="Filter the Grimoire"
      action={path}
      query={filter.query}
      shown={[]}
      clear={false}
      className="grimoire-list__row"
      searchHref={(query) => hrefFor(path, filter, held, query)}
      pickHref={({ id }) => lookHrefOf(GRIMOIRE_PARAMS.href(path, filter, { ...cursor }), id)}
      pickHeading={({ name }) => ({ title: name })}
      pickPlace={SPELL_LOOK_PLACE}
      source={{ kind: 'grimoire', workspaceId, status }}
    >
      <PanelCategories
        path={path}
        filter={filter}
        categories={categories}
        facets={facets}
        held={held}
        onHeld={setHeld}
      />
      {/* A view setting, not a filter: it sits in the row, inside the search landmark, and
          submits nothing. One stored choice serves this list and the Ingredients list. */}
      <CardDensitySwitch />
    </IngredientSearchForm>
  );
};

function filterOf(href: string): GrimoireListFilter {
  const params: Record<string, string[]> = {};
  const { searchParams } = new URL(href, 'http://localhost');
  for (const key of new Set(searchParams.keys())) params[key] = searchParams.getAll(key);
  return GRIMOIRE_PARAMS.read(params);
}

const GrimoireFilter = ({
  path,
  workspaceId,
  cursor,
  status,
  filter,
  categories,
  facets,
  total,
}: GrimoireFilterProps): ReactElement => {
  // Only a filter's navigation retypes the sentence, and while it is on its way the sentence
  // names the address being opened rather than the one shown.
  const { searching, target } = useListNavigation();
  const searched = searching && target !== undefined ? filterOf(target) : filter;
  const sentence = useMemo(
    () =>
      buildSearchSentence({
        filter: searched,
        labels: {
          categories: Object.fromEntries(categories.map(({ slug, name }) => [slug, name])),
          visibilities: Object.fromEntries(
            facets.visibilities.map(({ value, label }) => [value, label]),
          ),
          makers: Object.fromEntries(facets.makers.map(({ value, label }) => [value, label])),
          deities: Object.fromEntries(facets.deities.map(({ value, label }) => [value, label])),
          elements: Object.fromEntries(facets.elements.map(({ value, label }) => [value, label])),
        },
        total,
        noun: nounOf(status),
      }),
    [searched, categories, facets, total, status],
  );
  return (
    <>
      <GrimoireFilterRow
        path={path}
        workspaceId={workspaceId}
        cursor={cursor}
        status={status}
        filter={filter}
        categories={categories}
        facets={facets}
      />
      {/* An empty tab with no filter says so itself, so the count line stays out. */}
      {(total > 0 || sentence.hasFilter) && (
        <SearchSentence sentence={sentence} query={searched.query} pending={searching} />
      )}
    </>
  );
};

export default GrimoireFilter;
