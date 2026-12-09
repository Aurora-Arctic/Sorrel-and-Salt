import type { Meta } from '@storybook/nextjs-vite';
import type { ReactElement, ReactNode } from 'react';
import { fn } from 'storybook/test';
import RichTextEditor, { useRichTextEditor } from '.';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Admin / Rich Text Editor',
} satisfies Meta;
export default meta;

const SAMPLE = [
  '## Adding Testwort',
  '',
  'Press **Add**, name the Testwort, and *save* it. See [the basics](/help/testwort-basics).',
  '',
  '- Name it',
  '- Count it',
].join('\n');

const changed = fn();

// The editor takes its caller's editor, so the story makes one the way a form does. Nothing here saves what is typed.
const Editor = ({ markdown, invalid }: { markdown: string; invalid?: boolean }): ReactElement => {
  const editor = useRichTextEditor(markdown);
  return (
    <main className="page-frame">
      <RichTextEditor
        editor={editor}
        label="Body"
        onMarkdownChange={changed}
        required
        invalid={invalid}
      />
    </main>
  );
};

const EDITOR_STATES: Record<string, ReactNode> = {
  Filled: <Editor markdown={SAMPLE} />,
  Empty: <Editor markdown="" />,
  'Marked Invalid': <Editor markdown="" invalid />,
};

export const States: Story = {
  args: { state: 'Filled' },
  argTypes: {
    state: { control: 'select', options: Object.keys(EDITOR_STATES), mapping: EDITOR_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
