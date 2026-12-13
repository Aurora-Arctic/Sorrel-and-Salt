export interface DocumentEditorProps {
  documentId: string;
  /** The document's key: `terms` makes a publish ask every account to agree again. */
  documentKey: string;
  title: string;
  lede: string;
  body: string;
  /** The title and lede readers see, which a restore goes back to. */
  publishedTitle: string;
  publishedLede: string;
  publishedBody: string;
  revision: number | null;
  /** The version a publish would make, shown beside the title. */
  nextNumber: number;
}

export interface HeadingValues {
  title: string;
  lede: string;
}
