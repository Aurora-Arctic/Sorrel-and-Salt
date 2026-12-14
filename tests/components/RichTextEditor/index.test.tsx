import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import RichTextEditor, {
  markdownOf,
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

// A help body's screenshot is markdown's image, `![alt](src "caption")`, as the seeded Grimoire › Build a Spell holds.
const ALT = 'The Testwort spell builder, every section open';
const SCREENSHOT = `![${ALT}](/help/screens/spell-builder.png "The builder, every section open.")`;
const WITH_SCREENSHOT = `Before the screenshot.\n\n${SCREENSHOT}\n\nAfter the screenshot.`;

/** The editor over `markdown`, once its toolbar has settled; answers the instance and the Markdown each change reports. */
async function renderBody(
  markdown: string,
): Promise<{ editor: RichTextEditorInstance; reported: string[] }> {
  let held: RichTextEditorInstance | undefined;
  const reported: string[] = [];
  const Harness = () => {
    const editor = useRichTextEditor(markdown);
    held = editor;
    return (
      <RichTextEditor
        editor={editor}
        label="Body"
        onMarkdownChange={(changed) => reported.push(changed)}
      />
    );
  };
  render(<Harness />);
  await act(async () => {});
  return { editor: held!, reported };
}

const body = () => screen.getByRole('textbox', { name: 'Body' });

describe('RichTextEditor’s screenshots', () => {
  it('shows each screenshot in the body as an image named by its alt text', async () => {
    await renderBody(WITH_SCREENSHOT);

    expect(within(body()).getByRole('img', { name: ALT })).toBeInTheDocument();
  });

  it('holds the screenshot’s alt text in a field of its own, in the body', async () => {
    await renderBody(WITH_SCREENSHOT);

    expect(within(body()).getByRole('textbox', { name: /alt text/i })).toHaveValue(ALT);
  });

  it('writes an edited alt text into the Markdown, keeping the image’s address and caption', async () => {
    const { editor, reported } = await renderBody(WITH_SCREENSHOT);
    const altField = within(body()).getByRole('textbox', { name: /alt text/i });

    await userEvent.clear(altField);
    await userEvent.type(altField, 'A changed Testwort alt');

    const changed = SCREENSHOT.replace(ALT, 'A changed Testwort alt');
    expect(markdownOf(editor)).toBe(WITH_SCREENSHOT.replace(SCREENSHOT, changed));
    expect(reported[reported.length - 1]).toBe(markdownOf(editor));
  });

  // Precondition: the editor reads the body to the same Markdown, so the edit below is the only change.
  it('keeps the screenshot unchanged when the text around it is edited', async () => {
    const { editor } = await renderBody(WITH_SCREENSHOT);
    expect(markdownOf(editor)).toBe(WITH_SCREENSHOT);

    await act(async () => {
      editor.tf.insertText(' More.', { at: editor.api.end([]) });
    });

    expect(markdownOf(editor)).toBe(`${WITH_SCREENSHOT} More.`);
  });

  // The image is one block: typing where it stands puts no text into it and leaves it unchanged.
  it('takes no typed text into the screenshot’s block', async () => {
    const { editor } = await renderBody(WITH_SCREENSHOT);
    const image = editor.children.findIndex((node) => (node as { type?: string }).type === 'img');
    expect(image).toBeGreaterThan(-1);

    await act(async () => {
      editor.tf.insertText('stray', { at: { path: [image, 0], offset: 0 } });
    });

    expect(JSON.stringify(editor.children[image])).not.toContain('stray');
    expect(markdownOf(editor)).toBe(WITH_SCREENSHOT);
  });
});
