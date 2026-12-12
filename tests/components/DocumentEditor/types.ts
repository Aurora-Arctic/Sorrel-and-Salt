export type DiscardVariables = { documentId: string; expectedRevision: number };

// The title and lede form's operation, written by hand until codegen runs on it.
export interface UpdateDocumentMutationVariables {
  id: string;
  input: { title: string; lede: string };
}

export interface UpdateDocumentMutation {
  updateDocument: { id: string; title: string; lede: string };
}
