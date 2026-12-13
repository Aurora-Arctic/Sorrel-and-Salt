'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type {
  CompendiumIngredientInput,
  CompendiumIngredientUpdateInput,
  IngredientUpdateInput,
} from '../../gql/graphql';
import { graphqlRequest } from '../../lib/graphql-client';
import {
  CreateWorkspaceIngredientDocument,
  UpdateWorkspaceIngredientDocument,
  CreateCompendiumIngredientDocument,
  UpdateCompendiumIngredientDocument,
  DeleteCompendiumIngredientDocument,
  DeleteWorkspaceIngredientDocument,
} from './documents';
import type { IngredientSend, IngredientWritesParams, SavedIngredient } from './types';

export const useIngredientWrites = ({
  workspaceId,
  form,
  savedIdRef,
  revisionRef,
}: IngredientWritesParams) => {
  const send = async ({
    input,
    endRedirect,
    revision,
    shown,
  }: IngredientSend): Promise<SavedIngredient & { revision?: number | null }> => {
    const id = savedIdRef.current;
    const expectedRevision = revision ?? revisionRef.current ?? undefined;
    if (workspaceId !== null && id) {
      // A saved entry always holds a classification, and the select offers no
      // way back to none, so the whole input the update needs is what is sent.
      const answer = await graphqlRequest(UpdateWorkspaceIngredientDocument, {
        workspaceId,
        id,
        input: input as IngredientUpdateInput,
        expectedRevision,
      });
      return answer.updateIngredient;
    }
    if (workspaceId !== null) {
      const answer = await graphqlRequest(CreateWorkspaceIngredientDocument, {
        workspaceId,
        input,
      });
      return answer.createWorkspaceIngredient;
    }
    // The compendium resolver has refused a missing classification, so the
    // input is the compendium's, whose `nomenclature` is required.
    if (id) {
      // The update takes the whole entry, every field present, which the form's input always is.
      const answer = await graphqlRequest(UpdateCompendiumIngredientDocument, {
        id,
        input: {
          ...input,
          ...(shown !== undefined && { shown }),
        } as CompendiumIngredientUpdateInput,
        endRedirect,
        expectedRevision,
      });
      return answer.updateCompendiumIngredient;
    }
    const answer = await graphqlRequest(CreateCompendiumIngredientDocument, {
      input: { ...input, ...(shown !== undefined && { shown }) } as CompendiumIngredientInput,
      endRedirect,
    });
    return answer.createCompendiumIngredient;
  };

  // Writes go one at a time, each reading the id and revision the one before answered: Save's press
  // and the autosave's flush as the button goes busy would otherwise both create the entry.
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  // True from Save's press to its answer. The press disables Save, which blurs it with nothing
  // focused next, and the autosave's flush on leaving the form would write before Save has asked
  // its questions (a name the compendium bears) and so could create the entry unasked.
  const submitting = useRef(false);
  useEffect(() => {
    const node = form.current;
    if (!node) return;
    const hold = (event: FocusEvent) => {
      if (submitting.current) event.stopPropagation();
    };
    // Capture, so it runs before the autosave's own listener on this element.
    node.addEventListener('focusout', hold, true);
    return () => node.removeEventListener('focusout', hold, true);
  }, [form]);
  const createdByWrite = useRef(false);
  // What the last write sent, so a write queued behind it with the same input has nothing to add.
  const lastSent = useRef<{
    input: string;
    answer: SavedIngredient & { revision?: number | null };
  } | null>(null);
  const mutation = useMutation({
    mutationFn: (sending: IngredientSend): Promise<SavedIngredient> => {
      const turn = writes.current.then(async () => {
        const input = JSON.stringify([sending.input, sending.shown]);
        if (
          savedIdRef.current !== null &&
          sending.revision === undefined &&
          !sending.endRedirect &&
          lastSent.current?.input === input
        ) {
          createdByWrite.current = false;
          return lastSent.current.answer;
        }
        createdByWrite.current = savedIdRef.current === null;
        const answer = await send(sending);
        lastSent.current = { input, answer };
        savedIdRef.current = answer.id;
        revisionRef.current = answer.revision ?? null;
        return answer;
      });
      writes.current = turn.catch(() => undefined);
      return turn;
    },
  });

  const remove = useMutation({
    // Each tier answers with its own field and nothing reads it: a refusal throws, success is
    // the entry gone.
    mutationFn: async (id: string): Promise<void> => {
      if (workspaceId === null) await graphqlRequest(DeleteCompendiumIngredientDocument, { id });
      else await graphqlRequest(DeleteWorkspaceIngredientDocument, { id, workspaceId });
    },
  });

  return { mutation, remove, createdByWrite, submitting };
};
