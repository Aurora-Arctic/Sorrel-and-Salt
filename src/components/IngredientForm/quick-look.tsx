'use client';

import { useQuery } from '@tanstack/react-query';
import type { Route } from 'next';
import type { ReactElement } from 'react';
import { amountOf } from '@/lib/quantity';
import { graphql } from '@/lib/graphql-document';

import { graphqlQuery } from '../../lib/graphql-client';
import { notDone } from '../../lib/graphql-failure';
import { headingOf } from '../IngredientEntry/details-parts';
import { detailsHeading, detailsMarks } from '../IngredientEntry/details';
import { pendingHeading } from './quick-look-head';
import type { QuickLookNames } from './types';
import IngredientSummary from '../IngredientEntry/summary';
import type { SummaryJar } from '../IngredientEntry/types';
import Modal from '../Modal';
import ReadFailure from './read-failure';
import ModalLoading from '../Modal/loading';
import { applyCupboardEntry } from '@/modules/ingredients/validation/cupboard-merge';
import type { IngredientDetail } from '@/modules/ingredients';
import type { Looked } from './types';

export const INGREDIENT_NOT_LOADED = notDone('The ingredient', 'loaded');

// The Quick Look a duplicate row the coven already holds opens: the entry's details modal over the
// Add Ingredient form, read through /api/graphql so nothing typed is lost to a navigation
// (claude-docs/components/ingredient-form.md, "The duplicate warning").

const DuplicateQuickLookDocument = graphql(`
  query DuplicateQuickLook($id: ID!, $workspaceId: ID!) {
    ingredient(id: $id, workspaceId: $workspaceId) {
      id
      name
      canonicalName
      nomenclature
      description
      safetyNotes
      toxic
      isGlobal
      retired
      reviewedAt
      elements
      celestialBodies
      zodiacSigns
      colors
      audit {
        createdAt
        updatedAt
      }
      cupboardEntry(workspaceId: $workspaceId) {
        label
        description
        safetyNotes
        elements
        celestialBodies
        zodiacSigns
        colors
      }
      folkNames {
        name
      }
      categories {
        id
        name
        slug
        group {
          id
          name
          colorDark
          colorLight
        }
      }
      deities {
        name
        deity {
          otherNames
          tradition {
            name
          }
        }
      }
      variants {
        id
        form
        safetyNotes
        toxic
        formChoice {
          group {
            icon
          }
        }
      }
      stock(workspaceId: $workspaceId) {
        id
        variant {
          id
        }
        quantityOnHand
        unit
        lowStockThreshold
      }
    }
  }
`);

/**
 * The answer as the entry page's own shape, so the modal's head and body are the details modal's
 * own components. The rows are cast: the parts drawn read only the fields asked for above.
 */
function detailOf(looked: Looked, workspaceId: string): IngredientDetail {
  const tier = looked.isGlobal ? null : workspaceId;
  return {
    entry: {
      ...looked,
      workspaceId: tier,
      curatorReviewedAt: looked.reviewedAt,
      createdAt: looked.audit.createdAt,
      updatedAt: looked.audit.updatedAt,
    } as unknown as IngredientDetail['entry'],
    retired: looked.retired,
    cupboardEntry: looked.cupboardEntry as unknown as IngredientDetail['cupboardEntry'],
    folkNames: looked.folkNames.map(({ name }) => name),
    categories: looked.categories.map(({ group, ...category }) => ({
      category,
      group,
    })) as unknown as IngredientDetail['categories'],
    deities: looked.deities.map(({ name, deity }) => ({
      name,
      tradition: deity?.tradition?.name ?? null,
      otherNames: deity?.otherNames ?? [],
    })),
    substitutes: [],
    references: [],
    variants: looked.variants.map(({ formChoice, ...variant }) => ({
      variant: {
        ...variant,
        workspaceId: tier,
      } as unknown as IngredientDetail['variants'][number]['variant'],
      icon: formChoice?.group.icon ?? null,
      categories: [],
      substitutes: [],
      references: [],
    })),
  };
}

const jarsOf = (looked: Looked): SummaryJar[] =>
  looked.stock.map((jar) => ({
    variantId: jar.variant.id,
    quantity: amountOf(jar.quantityOnHand),
    unit: jar.unit,
    threshold: amountOf(jar.lowStockThreshold),
  }));

export function DuplicateQuickLook({
  id,
  entry,
  workspaceId,
  pageHref,
  onClose,
  returnTo,
}: {
  id: string;
  /** The row's names for the head while the read is out. Without `canonicalName` and
   * `nomenclature` the head draws a skeleton line. */
  entry: QuickLookNames;
  workspaceId: string;
  /** The entry's page, opened in a new tab so the form stays as it is. */
  pageHref: string;
  onClose: () => void;
  returnTo: () => HTMLElement | null;
}): ReactElement {
  const { data, error, isPending, refetch, isRefetching } = useQuery({
    ...graphqlQuery(DuplicateQuickLookDocument, { id, workspaceId }),
    // A failed read says so in the modal; it never takes the form down.
    throwOnError: false,
  });

  if (isPending || (error && isRefetching)) {
    return (
      <Modal {...pendingHeading(entry)} onClose={onClose} returnTo={returnTo} loading>
        <ModalLoading />
      </Modal>
    );
  }
  if (error) {
    return (
      <Modal {...pendingHeading(entry, false)} onClose={onClose} returnTo={returnTo}>
        <ReadFailure
          error={error}
          onRetry={() => void refetch()}
          fallback={INGREDIENT_NOT_LOADED}
        />
      </Modal>
    );
  }

  const detail = detailOf(data.ingredient, workspaceId);
  const shown = applyCupboardEntry(detail.entry, detail.cupboardEntry);
  return (
    <Modal
      {...headingOf({
        heading: detailsHeading(shown),
        marks: detailsMarks(detail, true),
        pageHref: pageHref as Route,
      })}
      onClose={onClose}
      returnTo={returnTo}
      readingBody
      foot={
        // A plain link rather than the details modal's PendingLink, which would
        // navigate this tab and lose the form.
        <div className="ingredient-details-foot">
          <a className="btn" href={pageHref} target="_blank" rel="noopener noreferrer">
            See in Your Cupboard<span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        </div>
      }
    >
      <IngredientSummary detail={detail} jars={jarsOf(data.ingredient)} />
    </Modal>
  );
}
