import { describe, expect, it } from 'vitest';
import { sourceFiles } from '../support/repo-scan';

// The components that draw nothing, each named with its reason in .claude/rules/components.md, "Layout".
const DRAWS_NOTHING = new Map([
  ['CovenSwitchTargets', 'renders nothing; its effect shows in the coven switcher story'],
  ['CovenFacts', 'renders nothing; its effect shows in the coven home story'],
  ['HashTarget', 'renders nothing; it only marks the row the page address names'],
]);

const COMPONENT_ENTRY = /^src\/components\/([^/]+)\/index\.tsx$/;

describe('component stories', () => {
  const files = new Set(sourceFiles({ under: 'src/components/' }));
  const components = [...files].flatMap((file) => COMPONENT_ENTRY.exec(file)?.[1] ?? []);
  const hasStory = (name: string) => files.has(`src/components/${name}/index.stories.tsx`);
  const listed = [...DRAWS_NOTHING.keys()];

  it('gives every component folder a story, bar the ones that draw nothing', () => {
    // Preconditions: the scan found the component folders, and most of them have a story.
    expect(components.length).toBeGreaterThan(100);
    expect(components.filter(hasStory).length).toBeGreaterThan(100);

    expect(components.filter((name) => !hasStory(name) && !DRAWS_NOTHING.has(name))).toEqual([]);
  });

  it('lists only existing components that have no story', () => {
    expect(listed.filter((name) => !components.includes(name))).toEqual([]);
    expect(listed.filter(hasStory)).toEqual([]);
  });
});
