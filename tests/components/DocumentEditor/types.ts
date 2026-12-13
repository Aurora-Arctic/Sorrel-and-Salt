export type DiscardVariables = { documentId: string; expectedRevision: number };

// The draft save carrying the title and lede, written by hand until codegen runs on it.
export interface SaveDraftWithHeadingVariables {
  documentId: string;
  title: string;
  lede: string;
  body: string;
  expectedRevision?: number | null;
}

export interface SaveDraftWithHeading {
  saveDocumentDraft: {
    id: string;
    number: number;
    title: string;
    lede: string;
    body: string;
    revision: number;
  };
}
