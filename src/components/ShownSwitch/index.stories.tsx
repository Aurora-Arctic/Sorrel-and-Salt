import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { useSteps } from '../../../.storybook/press';
import { StatesGrid } from '../../../.storybook/states-grid';
import ShownSwitch from '.';
import type { ShownSwitchProps } from './types';

const meta = {
  title: 'Controls / Shown Switch',
} satisfies Meta;
export default meta;

const COMMON: Pick<ShownSwitchProps, 'tip' | 'announcement' | 'accessibleName'> = {
  tip: (on) => (on ? 'Shown in the Compendium' : 'Hidden in the Compendium'),
  announcement: (on) =>
    on ? 'Shown in the public compendium.' : 'Hidden from the public compendium.',
  accessibleName: 'Shown in Compendium: Testwort',
};

export const States: StoryObj<{ onChange: (next: boolean) => void }> = {
  args: { onChange: fn() },
  render: ({ onChange }) => (
    <StatesGrid
      cell="14rem"
      states={{
        Shown: <ShownSwitch {...COMMON} shown onChange={onChange} />,
        Hidden: <ShownSwitch {...COMMON} shown={false} onChange={onChange} />,
        'Shown With Label': <ShownSwitch {...COMMON} shown label="Shown" onChange={onChange} />,
      }}
    />
  ),
};

const flip = (): void => {
  document.querySelector<HTMLInputElement>('input[role="switch"]')?.click();
};

// A save that never answers: the ring stays up.
export const Saving: StoryObj = {
  render: function Render() {
    useSteps([flip]);
    return <ShownSwitch {...COMMON} shown save={() => new Promise<void>(() => undefined)} />;
  },
};

export const Refused: StoryObj = {
  render: function Render() {
    useSteps([flip]);
    return <ShownSwitch {...COMMON} shown save={() => Promise.reject(new Error('Refused'))} />;
  },
};
