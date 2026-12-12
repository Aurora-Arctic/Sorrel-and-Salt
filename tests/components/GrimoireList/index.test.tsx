import type { Route } from 'next';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { router } from '../../support/next-navigation';
import GrimoireList from '@/components/GrimoireList';
import type { GrimoireListProps } from '@/components/GrimoireList/types';
import { GRIMOIRE_PARAMS } from '@/components/GrimoireList/params';
import { NEW_SPELL_TITLE } from '@/components/AppShell/add-href';
import { DEBOUNCE_MS } from '@/lib/debounce';
import { filterForm, sent } from '../../support/filter-form';
import { waitFor } from '../../support/ingredient-form';
import { typeIn } from '../../support/interact';
import { mockGraphQLQuery } from '../../support/msw/graphql';
import { Navigating } from '../../support/navigating';
import { renderWithQuery } from '../../support/render-with-query';

// The filter navigates through the App Router; Vitest hoists the mock above the imports.

// claude-docs/components/grimoire-list.md

const List = (props: GrimoireListProps): ReactElement => <GrimoireList {...props} />;

const PATH = '/coven/fixture-coven/grimoire' as Route;
const GROUP = { id: 'g1', name: 'Fixture Group', colorDark: '#a0c4ff', colorLight: '#1d3557' };

// Every facet as an empty address reads it, bar the search and categories each filter below states.
const NO_FILTER = GRIMOIRE_PARAMS.read({});
const OPEN = Object.fromEntries(
  Object.entries(NO_FILTER).filter(
    ([key]) => !['query', 'categories', 'categoryMode'].includes(key),
  ),
) as Omit<typeof NO_FILTER, 'query' | 'categories' | 'categoryMode'>;
const TWO_PICKS = { ...OPEN, elements: ['fire'], deities: ['typed:Testmars'] };

const props = (over: Partial<GrimoireListProps> = {}): GrimoireListProps => ({
  path: PATH,
  workspaceId: 'w1',
  covenSlug: 'fixture-coven',
  status: 'complete',
  canCreate: true,
  spells: [
    {
      id: 's1',
      title: 'Fixture Working',
      intent: 'To test a list.',
      status: 'complete',
      visibility: 'workspace',
      categories: [],
    },
    {
      id: 's2',
      title: 'Testwort Charm',
      intent: null,
      status: 'complete',
      visibility: 'workspace',
      categories: [],
    },
  ],
  filter: { query: '', categories: [], categoryMode: 'all', ...OPEN },
  categories: [
    {
      id: 'c1',
      slug: 'testwarding',
      name: 'Testwarding',
      description: null,
      group: GROUP,
    },
  ],
  facets: {
    moonPhases: [
      { value: 'Waxing Crescent', label: 'Waxing Crescent', count: 2 },
      { value: 'Full', label: 'Full', count: 0 },
    ],
    daysOfWeek: [{ value: 'Friday', label: 'Friday', count: 1 }],
    visibilities: [
      { value: 'private', label: 'Private', count: 1 },
      { value: 'workspace', label: 'Shared', count: 1 },
    ],
    makers: [{ value: 'u1', label: 'Fixture Member', count: 2 }],
    celestialBodies: [{ value: 'Testmars', label: 'Testmars', count: 1 }],
    zodiac: [{ value: 'Testaries', label: 'Testaries', count: 1 }],
    deities: [
      { value: 'testhecate-testgreek', label: 'Testhecate', count: 2, group: 'Testgreek' },
      { value: 'typed:Testmars', label: 'Testmars', count: 1 },
    ],
    elements: [
      { value: 'fire', label: 'Fire', count: 2 },
      { value: 'water', label: 'Water', count: 0 },
    ],
    colors: [
      { value: 'Testgreen', label: 'Testgreen', count: 0 },
      { value: 'Testred', label: 'Testred', count: 1 },
    ],
  },
  position: { page: 1, pages: 1 },
  total: 2,
  ...over,
});

describe('GrimoireList', () => {
  beforeEach(() => {
    router.push.mockReset();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  });

  it('lists each spell as an item of the Spells list, its card named by its title', () => {
    renderWithQuery(<List {...props()} />);
    const list = screen.getByRole('list', { name: 'Spells' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByRole('article', { name: 'Fixture Working' })).toBeInTheDocument();
    expect(within(list).getByRole('article', { name: 'Testwort Charm' })).toBeInTheDocument();
  });

  it('names the list Drafts on the Drafts tab', () => {
    renderWithQuery(<List {...props({ status: 'draft' })} />);
    expect(screen.getByRole('list', { name: 'Drafts' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Spells' })).not.toBeInTheDocument();
  });

  it('leaves each item unnamed, so the title is heard once, on its card', () => {
    renderWithQuery(<List {...props()} />);
    const items = within(screen.getByRole('list', { name: 'Spells' })).getAllByRole('listitem');
    for (const item of items) expect(item).not.toHaveAccessibleName();
  });

  it("links each card's title to the spell's recipe page", () => {
    renderWithQuery(<List {...props()} />);
    expect(screen.getByRole('link', { name: /Fixture Working/ })).toHaveAttribute(
      'href',
      '/coven/fixture-coven/grimoire/s1',
    );
    expect(screen.getByRole('link', { name: /Testwort Charm/ })).toHaveAttribute(
      'href',
      '/coven/fixture-coven/grimoire/s2',
    );
  });

  describe('Compact', () => {
    const html = document.documentElement;
    afterEach(() => {
      cleanup(); // unmount first, so clearing the attribute reaches no mounted switch
      html.removeAttribute('data-card-density');
      window.localStorage.clear();
    });

    it('offers the Compact switch in the filter row, on by default, and draws the cards compact', () => {
      renderWithQuery(<List {...props()} />);
      const control = screen.getByRole('switch', { name: 'Compact' });
      expect(control).toBeChecked();
      expect(screen.getByRole('list', { name: 'Spells' })).toHaveAttribute(
        'data-density',
        'compact',
      );
    });

    it('turning it off writes the one stored choice the Ingredients list reads', () => {
      renderWithQuery(<List {...props()} />);
      fireEvent.click(screen.getByRole('switch', { name: 'Compact' }));
      expect(html.getAttribute('data-card-density')).toBe('regular');
      expect(window.localStorage.getItem('card-density')).toBe('regular');
    });

    it('starts off when the page already carries a stored regular choice', () => {
      html.setAttribute('data-card-density', 'regular');
      renderWithQuery(<List {...props()} />);
      expect(screen.getByRole('switch', { name: 'Compact' })).not.toBeChecked();
    });
  });

  it('says there are no spells, and no list, when the tab holds none and no filter is in force', () => {
    renderWithQuery(<List {...props({ spells: [], total: 0, position: undefined })} />);
    expect(screen.getByRole('status', { name: 'No Spells' })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'No Matches' })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Spells' })).toBeNull();
  });

  // The roles named are the state's data: nothing else tells a viewer who to ask.
  it.each([
    ['complete', 'No Spells'],
    ['draft', 'No Drafts'],
  ] as const)(
    'names, to a viewer only, the roles that can write a spell on an empty %s tab',
    (status, name) => {
      const empty = { status, spells: [], total: 0, position: undefined };
      const { unmount } = renderWithQuery(<List {...props({ ...empty, canCreate: false })} />);
      const state = () => screen.getByRole('status', { name });
      expect(state()).toHaveTextContent(/\bpractitioner\b/i);
      expect(state()).toHaveTextContent(/\bsteward\b/i);
      unmount();
      renderWithQuery(<List {...props(empty)} />);
      expect(state()).not.toHaveTextContent(/\bpractitioner\b|\bsteward\b/i);
    },
  );

  // A writer's empty Spells tab points at the New Spell button by its name; an observer has no such button, so
  // their empty tab names none and keeps only the opening sentence the writer's starts with.
  it("names the New Spell button on a writer's empty Spells tab, and none on an observer's", () => {
    const empty = { status: 'complete' as const, spells: [], total: 0, position: undefined };
    const state = () => screen.getByRole('status', { name: 'No Spells' });
    const sentence = () => within(state()).getAllByRole('paragraph')[0]!.textContent ?? '';

    const { unmount } = renderWithQuery(<List {...props(empty)} />);
    expect(state()).toHaveTextContent(NEW_SPELL_TITLE);
    const writers = sentence();
    unmount();

    renderWithQuery(<List {...props({ ...empty, canCreate: false })} />);
    expect(state()).not.toHaveTextContent(NEW_SPELL_TITLE);
    const observers = sentence();
    expect(observers).not.toBe('');
    expect(writers.startsWith(observers)).toBe(true);
    expect(writers.length).toBeGreaterThan(observers.length);
  });

  it("names no button on a writer's empty Drafts tab", () => {
    renderWithQuery(
      <List {...props({ status: 'draft', spells: [], total: 0, position: undefined })} />,
    );
    expect(screen.getByRole('status', { name: 'No Drafts' })).not.toHaveTextContent(
      NEW_SPELL_TITLE,
    );
  });

  it('links an empty tab to the Grimoire help article', () => {
    renderWithQuery(
      <List {...props({ status: 'complete', spells: [], total: 0, position: undefined })} />,
    );

    expect(
      within(screen.getByRole('status', { name: 'No Spells' })).getByRole('link', {
        name: 'Learn More',
      }),
    ).toHaveAttribute('href', '/help/grimoire');
  });

  it('names the drafts tab in its empty region', () => {
    renderWithQuery(
      <List
        {...props({
          status: 'draft',
          path: `${PATH}/drafts` as Route,
          spells: [],
          total: 0,
          position: undefined,
        })}
      />,
    );
    expect(screen.getByRole('status', { name: 'No Drafts' })).toBeInTheDocument();
  });

  it('says nothing matched, rather than that there are none, when a filter is in force', () => {
    renderWithQuery(
      <List
        {...props({
          spells: [],
          total: 0,
          position: undefined,
          filter: { query: 'nothing', categories: [], categoryMode: 'all', ...OPEN },
        })}
      />,
    );
    expect(screen.getByRole('status', { name: 'No Matches' })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'No Spells' })).toBeNull();
  });

  // The empty region says there are none, so the count line above it, which would say so too, is not drawn:
  // the one status region left is the empty one. With a filter in force the count line stays, as it carries
  // the search sentence the no-match region leans on.
  it('draws no count line over an empty tab, and keeps it over a filter that matched nothing', () => {
    // The title box's results announcer is a status region too, empty until a search offers titles.
    const saying = () => screen.getAllByRole('status').filter((region) => region.textContent);
    const empty = { spells: [], total: 0, position: undefined };
    const { unmount } = renderWithQuery(<List {...props(empty)} />);
    expect(saying()).toEqual([screen.getByRole('status', { name: 'No Spells' })]);
    unmount();

    renderWithQuery(
      <List
        {...props({
          ...empty,
          filter: { query: 'nothing', categories: [], categoryMode: 'all', ...OPEN },
        })}
      />,
    );
    expect(saying()).toHaveLength(2);
  });

  // A filter that matched nothing offers the way back to the whole tab: its own address, every filter
  // dropped. An empty tab with no filter has nothing to clear.
  it('offers Clear Filters where a filter matched nothing, back to the tab with no filter', () => {
    const empty = { spells: [], total: 0, position: undefined };
    renderWithQuery(
      <List
        {...props({
          ...empty,
          status: 'draft',
          path: `${PATH}/drafts` as Route,
          filter: { query: 'nothing', categories: ['testwarding'], categoryMode: 'all', ...OPEN },
        })}
      />,
    );
    const state = screen.getByRole('status', { name: 'No Matches' });
    expect(within(state).getByRole('link', { name: 'Clear Filters' })).toHaveAttribute(
      'href',
      `${PATH}/drafts`,
    );
    cleanup();

    renderWithQuery(<List {...props(empty)} />);
    expect(screen.queryByRole('link', { name: 'Clear Filters' })).toBeNull();
  });

  it("searches by title from its own tab's address", () => {
    renderWithQuery(
      <List
        {...props({ filter: { query: 'hearth', categories: [], categoryMode: 'all', ...OPEN } })}
      />,
    );
    const form = filterForm('Filter the Grimoire');
    expect(form).toHaveAttribute('action', PATH);
    expect(within(form).getByRole('combobox', { name: 'Title' })).toHaveValue('hearth');
    expect(sent(form)).toBe('query=hearth&visibility=');
  });

  // Regression: the box went back to the title searched when its results arrived, losing what was typed meanwhile.
  it('keeps the title typed after a search is sent when that search arrives', () => {
    const titleBox = () => screen.getByRole('combobox', { name: 'Title' });
    const { rerender } = renderWithQuery(<List {...props()} />);
    fireEvent.change(titleBox(), { target: { value: 'rose' } });
    fireEvent.submit(filterForm('Filter the Grimoire'));
    expect(
      new URL(router.push.mock.lastCall![0], 'http://localhost').searchParams.get('query'),
    ).toBe('rose');

    fireEvent.change(titleBox(), { target: { value: 'rosemary' } });
    rerender(
      <List
        {...props({ filter: { query: 'rose', categories: [], categoryMode: 'all', ...OPEN } })}
      />,
    );

    expect(titleBox()).toHaveValue('rosemary');
  });

  it('applies a category picked in the panel to the tab address, as its slug', async () => {
    renderWithQuery(
      <Navigating push={router.push}>
        <List {...props()} />
      </Navigating>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    const box = screen.getByRole('combobox', { name: 'Category' });
    box.focus();
    fireEvent.click(screen.getByRole('button', { name: 'Show Category suggestions' }));
    fireEvent.click(screen.getByRole('option', { name: /^Testwarding/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }));
    });

    const pushed = new URL(router.push.mock.lastCall![0], 'http://localhost');
    expect(pushed.pathname).toBe(PATH);
    expect(pushed.searchParams.getAll('categories')).toEqual(['testwarding']);
  });

  it('offers each category with how many spells it holds, and no category that holds none', () => {
    const category = (slug: string, name: string, count: number) => ({
      id: slug,
      slug,
      name,
      description: null,
      group: GROUP,
      count,
    });
    renderWithQuery(
      <Navigating push={router.push}>
        <List
          {...props({
            categories: [
              category('testwarding', 'Testwarding', 3),
              category('testmending', 'Testmending', 0),
            ],
          })}
        />
      </Navigating>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    screen.getByRole('combobox', { name: 'Category' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'Show Category suggestions' }));

    expect(screen.getByRole('option', { name: /^Testwarding\D*3/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /^Testmending/ })).not.toBeInTheDocument();
  });

  describe('the four facets', () => {
    const open = () => {
      fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    };
    const show = (field: string) => {
      const box = screen.getByRole('combobox', { name: field });
      act(() => box.focus());
      fireEvent.keyDown(box, { key: 'ArrowDown' });
    };
    const pick = async (field: string, option: RegExp) => {
      await act(async () => show(field));
      await act(async () => {
        fireEvent.click(screen.getByRole('option', { name: option }));
      });
    };
    const apply = async () => {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }));
      });
      return new URL(router.push.mock.lastCall![0], 'http://localhost').searchParams;
    };

    it('applies a moon phase and a day picked in the panel to the address', async () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      await pick('Moon Phases', /^Waxing Crescent/);
      await pick('Days of the Week', /^Friday/);
      const params = await apply();
      expect(params.getAll('moonPhase')).toEqual(['Waxing Crescent']);
      expect(params.getAll('dayOfWeek')).toEqual(['Friday']);
    });

    it('applies a visibility and a member picked in the panel to the address', async () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      await pick('Coven Members', /^Fixture Member/);
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Visibility' })).getByRole('radio', {
          name: 'Private 1',
        }),
      );
      const params = await apply();
      expect(params.getAll('visibility')).toEqual(['private']);
      expect(params.getAll('maker')).toEqual(['u1']);
    });

    it('offers a value with its count, and leaves out one that holds no spell', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      show('Moon Phases');
      expect(screen.getByRole('option', { name: /^Waxing Crescent\D*2/ })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /^Full/ })).not.toBeInTheDocument();
    });

    it('offers Any, Private and Shared with their counts, resting on Any', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      const visibility = within(screen.getByRole('group', { name: 'Visibility' }));
      expect(visibility.getByRole('radio', { name: 'Any' })).toBeChecked();
      expect(visibility.getByRole('radio', { name: 'Private 1' })).toBeInTheDocument();
      expect(visibility.getByRole('radio', { name: 'Shared 1' })).toBeInTheDocument();
    });

    it('leaves visibility out of the address when Any is chosen again', async () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List
            {...props({
              filter: {
                query: '',
                categories: [],
                categoryMode: 'all',
                ...OPEN,
                visibility: 'private',
              },
            })}
          />
        </Navigating>,
      );
      open();
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Visibility' })).getByRole('radio', {
          name: 'Any',
        }),
      );
      const params = await apply();
      expect(params.has('visibility')).toBe(false);
    });

    it('rests on Any, disabled, when Private or Shared holds no spell', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List
            {...props({
              facets: {
                ...props().facets,
                visibilities: [
                  { value: 'private', label: 'Private', count: 0 },
                  { value: 'workspace', label: 'Shared', count: 2 },
                ],
              },
            })}
          />
        </Navigating>,
      );
      open();
      const chip = within(screen.getByRole('group', { name: 'Visibility' })).getByRole('button', {
        name: /Any/,
      });
      expect(chip).toBeDisabled();
    });

    it('names each box in the plural, as it takes several, and says when it has none to offer', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props({ facets: { ...props().facets, makers: [] } })} />
        </Navigating>,
      );
      open();
      const members = screen.getByRole('combobox', { name: 'Coven Members' });
      expect(members).toHaveAttribute('placeholder', 'No Coven Members');
      expect(screen.getByRole('combobox', { name: 'Days of the Week' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Show Moon Phases suggestions' }),
      ).toBeInTheDocument();
    });

    it('draws the icon of a moon phase beside it in the list', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      show('Moon Phases');
      expect(
        screen.getByRole('option', { name: /^Waxing Crescent/ }).querySelector('svg'),
      ).not.toBeNull();
    });

    it('counts the facets in the Filters button and says them in the search sentence', () => {
      renderWithQuery(
        <List
          {...props({
            filter: {
              query: '',
              categories: [],
              categoryMode: 'all',
              ...OPEN,
              moonPhases: ['Waxing Crescent'],
              visibility: 'workspace',
              makers: ['u1'],
            },
          })}
        />,
      );
      expect(screen.getByRole('button', { name: /^Filters.*3/ })).toBeInTheDocument();
      expect(document.body).toHaveTextContent(
        /in the moon phase Waxing Crescent, that are shared, made by Fixture Member/,
      );
    });

    it('says nothing matched, not that there are none, when only a facet is in force', () => {
      renderWithQuery(
        <List
          {...props({
            spells: [],
            total: 0,
            position: undefined,
            filter: { query: '', categories: [], categoryMode: 'all', ...OPEN, makers: ['u1'] },
          })}
        />,
      );
      expect(screen.getByRole('status', { name: 'No Matches' })).toBeInTheDocument();
    });

    it('applies picks from two correspondence pickers to their own address parameters', async () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      await pick('Elements', /^Fire\D*2/);
      await pick('Deities', /^Testmars\D*1/);
      await pick('Deities', /^Testhecate\D*2/);
      const params = await apply();
      expect(params.getAll('elements')).toEqual(['fire']);
      expect(params.getAll('deities')).toEqual(['typed:Testmars', 'testhecate-testgreek']);
      expect(params.has('correspondence')).toBe(false);
    });

    it('offers five correspondence pickers, each listing its own values by name with their counts, and leaves out one on no spell', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      for (const label of ['Celestial Bodies', 'Zodiac', 'Deities', 'Elements', 'Colours']) {
        expect(screen.getAllByRole('combobox', { name: label })).toHaveLength(1);
      }
      expect(screen.queryByRole('combobox', { name: 'Correspondences' })).not.toBeInTheDocument();

      show('Celestial Bodies');
      expect(screen.getByRole('option', { name: /^Testmars\D*1/ })).toBeInTheDocument();
      show('Zodiac');
      expect(screen.getByRole('option', { name: /^Testaries\D*1/ })).toBeInTheDocument();
      show('Elements');
      expect(screen.getByRole('option', { name: /^Fire\D*2/ })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /^Water/ })).not.toBeInTheDocument();
      show('Colours');
      expect(screen.getByRole('option', { name: /^Testred\D*1/ })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /^Testgreen/ })).not.toBeInTheDocument();
    });

    it('lists a compendium deity under its tradition and a typed deity under no heading', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props()} />
        </Navigating>,
      );
      open();
      show('Deities');
      expect(
        within(screen.getByRole('group', { name: 'Testgreek' })).getByRole('option', {
          name: /^Testhecate\D*2/,
        }),
      ).toBeInTheDocument();
      const typed = screen.getByRole('option', { name: /^Testmars\D*1/ });
      expect(typed.closest('[role="group"]')).toBeNull();
    });

    it('shows a picked deity as a chip named by the deity alone', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List
            {...props({
              filter: {
                query: '',
                categories: [],
                categoryMode: 'all',
                ...OPEN,
                deities: ['testhecate-testgreek'],
              },
            })}
          />
        </Navigating>,
      );
      open();
      expect(screen.getByRole('button', { name: 'Remove Deity: Testhecate' })).toBeInTheDocument();
    });

    it('offers the correspondence pickers on the Drafts tab too', () => {
      renderWithQuery(
        <Navigating push={router.push}>
          <List {...props({ status: 'draft' })} />
        </Navigating>,
      );
      open();
      show('Elements');
      expect(screen.getByRole('option', { name: /^Fire\D*2/ })).toBeInTheDocument();
    });

    it('counts each correspondence pick, across pickers, in the Filters button', () => {
      renderWithQuery(
        <List
          {...props({
            filter: { query: '', categories: [], categoryMode: 'all', ...TWO_PICKS },
          })}
        />,
      );
      expect(screen.getByRole('button', { name: /^Filters\D*2/ })).toBeInTheDocument();
    });

    it('says nothing matched, not that there are none, when only correspondence picks are in force', () => {
      renderWithQuery(
        <List
          {...props({
            spells: [],
            total: 0,
            position: undefined,
            filter: { query: '', categories: [], categoryMode: 'all', ...TWO_PICKS },
          })}
        />,
      );
      expect(screen.getByRole('status', { name: 'No Matches' })).toBeInTheDocument();
    });
  });
  describe('picking a title from the dropdown', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      mockGraphQLQuery('GrimoireSearchMatches', () => ({
        grimoire: {
          pageInfo: { hasNextPage: false },
          edges: [{ node: { id: 's9', title: 'Hearth Ward' } }],
        },
      }));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("opens the spell's Quick Look over the page and filter shown, not its recipe page", async () => {
      const filter = {
        query: '',
        categories: [],
        categoryMode: 'all' as const,
        ...OPEN,
        moonPhases: ['Full'],
      };
      const cursor = { after: 'cursor-x' };
      renderWithQuery(<List {...props({ filter, cursor })} />);

      const box = screen.getByRole('combobox', { name: 'Title' });
      act(() => box.focus());
      typeIn(box, 'hearth');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
      });
      fireEvent.click(await screen.findByRole('option', { name: 'Hearth Ward' }));
      await waitFor(() => expect(router.push).toHaveBeenCalled());

      expect(router.push.mock.calls).toEqual([
        [`${GRIMOIRE_PARAMS.href(PATH, filter, cursor)}&spell=s9`],
      ]);
    });
  });
});
