import type { useEditorRef } from 'platejs/react';
import type { ReactElement } from 'react';

export type EditorRef = ReturnType<typeof useEditorRef>;

export interface ToolbarButton {
  label: string;
  icon: ReactElement;
  pressed?: (editor: EditorRef) => boolean;
  available?: (editor: EditorRef) => boolean;
  run: (editor: EditorRef) => void;
}
