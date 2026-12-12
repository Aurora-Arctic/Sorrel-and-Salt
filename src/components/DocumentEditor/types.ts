export interface DocumentEditorProps {
  documentId: string;
  /** The document's key: `terms` makes a publish ask every account to agree again. */
  documentKey: string;
  title: string;
  lede: string;
  body: string;
  publishedBody: string;
  revision: number | null;
  /** The version a publish would make, shown beside the title. */
  nextNumber: number;
}

export interface DocumentTitleFormProps {
  documentId: string;
  title: string;
  lede: string;
  /** Told whenever the title or lede differs from what was saved, so the editor's leave guard holds it too. */
  onDirtyChange: (dirty: boolean) => void;
}

export interface HeadingValues {
  title: string;
  lede: string;
}
