'use client';

import { Plate, PlateContent, usePlateEditor } from 'platejs/react';
import { type ReactElement, useId, useState } from 'react';
import { CharacterCount, describedByWithCount } from '../Field';
import { editorPlugins } from './elements';
import { editorValueToMarkdown, markdownToEditorValue } from './markdown';
import Toolbar from './toolbar';

// Markdown edited as the public page draws it, in a bordered box under a formatting toolbar. Its caller holds the editor, from
// `useRichTextEditor`, so it can read or replace the text; the library is large, so a caller loads its form with `next/dynamic`.

/** The editor for `markdown`, read once when it is made. */
export function useRichTextEditor(markdown: string) {
  return usePlateEditor({ plugins: editorPlugins, value: () => markdownToEditorValue(markdown) });
}

export type RichTextEditorInstance = ReturnType<typeof useRichTextEditor>;

/** The editor's text as Markdown, as a save would store it. */
export function markdownOf(editor: RichTextEditorInstance): string {
  return editorValueToMarkdown(editor.children as never);
}

const RichTextEditor = ({
  editor,
  label,
  onMarkdownChange,
  required,
  invalid,
  describedBy,
  limit,
}: {
  editor: RichTextEditorInstance;
  /** The text box's accessible name; the toolbar is "<label> Formatting". */
  label: string;
  onMarkdownChange: (markdown: string) => void;
  required?: boolean;
  invalid?: boolean;
  /** The ids of the lines that describe the text box: its error, for a form's field. */
  describedBy?: string;
  /** A soft limit on the Markdown, in characters: a count shows from three quarters of it, and typing is never stopped. */
  limit?: number;
}): ReactElement => {
  const countId = useId();
  const [length, setLength] = useState(() => markdownOf(editor).length);
  const describedByIds = describedByWithCount(describedBy, limit, countId, length);
  return (
    <div className="document-page__body rich-text-editor">
      <Plate
        editor={editor}
        onValueChange={({ value }) => {
          const markdown = editorValueToMarkdown(value as never);
          setLength(markdown.length);
          onMarkdownChange(markdown);
        }}
      >
        <Toolbar label={label} />
        <PlateContent
          aria-label={label}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedByIds || undefined}
        />
      </Plate>
      {limit ? <CharacterCount id={countId} length={length} limit={limit} /> : null}
    </div>
  );
};

export default RichTextEditor;
