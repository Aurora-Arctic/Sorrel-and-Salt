import type { ReactElement } from 'react';
import { RichTextEditorSkeleton } from '../RichTextEditor/skeleton';
import Skeleton from '../Skeleton';
import { FieldFace } from '../Skeleton/field';

// The editor while it loads, drawn from the editor's own classes and fixed words: the Title and Lede form's labels,
// controls and Save row, then the toolbar, text box and buttons, so each stands where the real one will.
export const DocumentEditorSkeleton = (): ReactElement => (
  <div className="document-editor">
    <h2>
      <span className="visually-hidden">Loading</span>
      <Skeleton shape="line" quiet />
    </h2>
    <div className="form document-editor__heading" aria-hidden="true">
      <FieldFace label="Title" required />
      <FieldFace label="Lede" required tip className="document-editor__lede-face" />
      <div className="form__actions">
        <button type="button" className="btn btn--solid" disabled>
          Save Title and Lede
        </button>
      </div>
    </div>
    <RichTextEditorSkeleton label="Document Text" />
    <div className="document-editor__bar" aria-hidden="true">
      <span className="btn">Save Draft</span>
      <span className="btn btn--caution">Publish</span>
      <span className="btn btn--quiet">Restore</span>
    </div>
  </div>
);
