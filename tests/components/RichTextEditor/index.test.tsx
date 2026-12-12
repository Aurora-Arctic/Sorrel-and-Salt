import { act, render, screen } from '@testing-library/react';
import { describe, it } from 'vitest';
import RichTextEditor, {
  type RichTextEditorInstance,
  useRichTextEditor,
} from '@/components/RichTextEditor';
import { TEXT_MAX_LENGTH } from '@/lib/text-limits';
import { expectCountNearLimit } from '../../support/character-count';

/** The editor, empty, with `limit` set, once its toolbar has settled; returns the instance so a test can write into it. */
async function renderEditor(limit: number): Promise<RichTextEditorInstance> {
  let held: RichTextEditorInstance | undefined;
  const Harness = () => {
    const editor = useRichTextEditor('');
    held = editor;
    return (
      <RichTextEditor editor={editor} label="Body" limit={limit} onMarkdownChange={() => {}} />
    );
  };
  render(<Harness />);
  await act(async () => {});
  return held!;
}

describe('RichTextEditor’s character count', () => {
  it('counts down to its limit as its Markdown nears it', async () => {
    const editor = await renderEditor(TEXT_MAX_LENGTH);

    // A contenteditable takes no change event, so the text goes in through the editor itself.
    // The toolbar redraws after the change lands, so the insert waits for it.
    await expectCountNearLimit(
      screen.getByRole('textbox', { name: 'Body' }),
      TEXT_MAX_LENGTH,
      (text) =>
        act(async () => {
          editor.tf.insertText(text, { at: editor.api.end([]) });
        }),
    );
  });
});
