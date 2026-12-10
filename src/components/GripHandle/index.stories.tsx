import { useSortable } from '@dnd-kit/sortable';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { ReactElement } from 'react';
import { fn } from 'storybook/test';
import { SortableColumn } from '@/lib/sortable/column';
import GripHandle from '.';

// The grip needs a sortable, so it stands in a column of rows as the lists draw it.
const NAMES = ['Testwort Basics', 'Testwort Stock', 'Testwort Drafts'];
const IDS = ['g1', 'g2', 'g3'];

const Row = ({
  id,
  name,
  disabled,
}: {
  id: string;
  name: string;
  disabled?: boolean;
}): ReactElement => {
  const sortable = useSortable({ id, disabled });
  const { setNodeRef } = sortable;
  return (
    <li ref={setNodeRef}>
      <GripHandle
        sortable={sortable}
        name={name}
        className="help-outline__grip"
        disabled={disabled}
      >
        {name}
      </GripHandle>
    </li>
  );
};

const Column = ({
  onMove,
  frozen,
}: {
  onMove: (from: number, to: number) => void;
  frozen?: string;
}): ReactElement => (
  <SortableColumn ids={IDS} names={NAMES} onMove={onMove}>
    <ul>
      {IDS.map((id, at) => (
        <Row key={id} id={id} name={NAMES[at] ?? id} disabled={NAMES[at] === frozen} />
      ))}
    </ul>
  </SortableColumn>
);

const meta = {
  title: 'Controls / Grip Handle',
  component: Column,
  args: { onMove: fn() },
} satisfies Meta<typeof Column>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OneRowHeldStill: Story = { args: { frozen: 'Testwort Stock' } };
