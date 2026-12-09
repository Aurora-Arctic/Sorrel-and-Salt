import { graphql } from '@/lib/graphql-document';

export const CreateWorkspaceIngredientDocument = graphql(`
  mutation CreateWorkspaceIngredient($workspaceId: ID!, $input: IngredientInput!) {
    createWorkspaceIngredient(workspaceId: $workspaceId, input: $input) {
      id
      name
      slug
      revision
      stock(workspaceId: $workspaceId) {
        quantityOnHand
        unit
        variant {
          form
        }
      }
    }
  }
`);

export const UpdateWorkspaceIngredientDocument = graphql(`
  mutation UpdateWorkspaceIngredient(
    $workspaceId: ID!
    $id: ID!
    $input: IngredientUpdateInput!
    $expectedRevision: Int
  ) {
    updateIngredient(
      workspaceId: $workspaceId
      id: $id
      input: $input
      expectedRevision: $expectedRevision
    ) {
      id
      name
      slug
      revision
    }
  }
`);

export const AddCupboardEntryDocument = graphql(`
  mutation AddCupboardEntryFromForm(
    $workspaceId: ID!
    $ingredientId: ID!
    $input: CupboardEntryInput
  ) {
    addCupboardEntry(workspaceId: $workspaceId, ingredientId: $ingredientId, input: $input) {
      id
    }
  }
`);

export const CreateCompendiumIngredientDocument = graphql(`
  mutation CreateCompendiumIngredient($input: CompendiumIngredientInput!, $endRedirect: Boolean) {
    createCompendiumIngredient(input: $input, endRedirect: $endRedirect) {
      id
      name
      slug
      revision
    }
  }
`);

export const UpdateCompendiumIngredientDocument = graphql(`
  mutation UpdateCompendiumIngredient(
    $id: ID!
    $input: CompendiumIngredientUpdateInput!
    $endRedirect: Boolean
    $expectedRevision: Int
  ) {
    updateCompendiumIngredient(
      id: $id
      input: $input
      endRedirect: $endRedirect
      expectedRevision: $expectedRevision
    ) {
      id
      name
      slug
      revision
    }
  }
`);

export const DeleteCompendiumIngredientDocument = graphql(`
  mutation DeleteCompendiumIngredient($id: ID!) {
    deleteCompendiumIngredient(id: $id)
  }
`);

// A coven's own entry is deleted from this coven alone: a spell holding it still reaches it.
export const DeleteWorkspaceIngredientDocument = graphql(`
  mutation DeleteWorkspaceIngredient($id: ID!, $workspaceId: ID!) {
    deleteIngredient(id: $id, workspaceId: $workspaceId)
  }
`);

export const PossibleDuplicatesDocument = graphql(`
  query PossibleDuplicates($workspaceId: ID, $name: String!, $first: Int) {
    possibleDuplicates(workspaceId: $workspaceId, name: $name, first: $first) {
      edges {
        node {
          id
          name
          canonicalName
          nomenclature
          slug
          isGlobal
          inCupboard(workspaceId: $workspaceId)
        }
      }
    }
  }
`);

// The compendium entries whose name is the typed one exactly: asked
// when a save is sent, since only a save is held on the answer.
export const CompendiumMatchesDocument = graphql(`
  query CompendiumMatches($workspaceId: ID!, $name: String!, $first: Int) {
    compendiumMatches(workspaceId: $workspaceId, name: $name, first: $first) {
      edges {
        node {
          id
          name
          canonicalName
          nomenclature
          slug
          isGlobal
          inCupboard(workspaceId: $workspaceId)
        }
      }
    }
  }
`);

export const CreateReferenceDocument = graphql(`
  mutation CreateReference($workspaceId: ID, $input: ReferenceInput!) {
    createReference(workspaceId: $workspaceId, input: $input) {
      id
      citation
      isGlobal
      kind
      authors
      title
      container
    }
  }
`);

export const UpdateReferenceDocument = graphql(`
  mutation UpdateReference($workspaceId: ID, $id: ID!, $input: ReferenceInput!) {
    updateReference(workspaceId: $workspaceId, id: $id, input: $input) {
      id
      citation
      isGlobal
      kind
      authors
      title
      container
    }
  }
`);

export const ReferenceDocument = graphql(`
  query Reference($workspaceId: ID, $id: ID!) {
    reference(workspaceId: $workspaceId, id: $id) {
      id
      kind
      title
      authors
      container
      contributors
      edition
      volume
      issue
      series
      place
      publisher
      published
      pages
      host
      url
      modified
      accessed
      note
      scholarly
    }
  }
`);
