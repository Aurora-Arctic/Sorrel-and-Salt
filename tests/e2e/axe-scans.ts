import type { Persona, RouteScan, ModalScan, SweepTest } from './types';

export const ROUTE_SCANS = [
  // Open to everyone.
  { route: '/', as: ['signedOut'] },
  { route: '/[...missing]', as: ['signedOut'], status: 404 },
  { route: '/compendium', as: ['signedOut'] },
  { route: '/compendium/ingredients/[slug]', as: ['signedOut'] },
  { route: '/privacy', as: ['signedOut'] },
  { route: '/privacy/versions/[number]', as: ['signedOut'] },
  { route: '/disclaimer', as: ['signedOut'] },
  { route: '/disclaimer/versions/[number]', as: ['signedOut'] },
  { route: '/about', as: ['signedOut'] },
  { route: '/code-of-ethics', as: ['signedOut'] },
  { route: '/code-of-ethics/versions/[number]', as: ['signedOut'] },
  { route: '/terms', as: ['signedOut'] },
  { route: '/terms/versions/[number]', as: ['signedOut'] },
  { route: '/support', as: ['signedOut', 'user'] },
  { route: '/support/request', as: ['signedOut'] },
  { route: '/sign-in', as: ['signedOut'] },
  { route: '/forgot-password', as: ['signedOut'] },
  { route: '/reset-password', as: ['signedOut'] },
  { route: '/help', as: ['signedOut', 'user'] },
  { route: '/help/glossary', as: ['signedOut'] },
  { route: '/help/search', as: ['signedOut'] },
  { route: '/help/[slug]', as: ['signedOut'] },
  { route: '/help/[slug]/[child]', as: ['signedOut'] },

  // An account with no coven seat, or one held back by the gates.
  { route: '/coven', as: ['user'] },
  { route: '/coven/new', as: ['user', 'keeper'] },
  { route: '/invite/[token]', as: ['invitee'] },
  { route: '/i/[token]', as: ['user'] },
  { route: '/account', as: ['user'] },
  { route: '/account/sign-in', as: ['user'] },
  { route: '/account/support', as: ['user'] },
  { route: '/account/email', as: ['unverified'] },
  { route: '/account/terms', as: ['unagreed'] },
  { route: '/account/second-factor-required', as: ['heldBackKeeper'] },
  { route: '/access-paused', as: ['pausedAccount'] },
  { route: '/coven-paused/[slug]', as: ['pausedMember'] },

  // A coven, as each of its roles.
  { route: '/coven/[slug]', as: ['observer', 'practitioner', 'steward'] },
  { route: '/coven/[slug]/members', as: ['practitioner', 'steward'] },
  { route: '/coven/[slug]/invitations', as: ['steward'] },
  { route: '/coven/[slug]/ingredients', as: ['observer', 'practitioner', 'steward'] },
  { route: '/coven/[slug]/ingredients/[id]', as: ['observer', 'practitioner', 'steward'] },
  { route: '/coven/[slug]/grimoire', as: ['observer', 'practitioner', 'steward'] },
  { route: '/coven/[slug]/grimoire/drafts', as: ['practitioner', 'steward'] },
  { route: '/coven/[slug]/grimoire/[id]', as: ['observer', 'practitioner', 'steward'] },

  // Curation.
  { route: '/curator', as: ['curator'] },
  { route: '/curator/compendium', as: ['curator'] },
  { route: '/curator/categories', as: ['curator'] },
  { route: '/curator/category-groups', as: ['curator'] },
  { route: '/curator/forms', as: ['curator'] },
  { route: '/curator/form-groups', as: ['curator'] },
  { route: '/curator/celestial-bodies', as: ['curator'] },
  { route: '/curator/zodiac-signs', as: ['curator'] },
  { route: '/curator/deities', as: ['curator'] },
  { route: '/curator/deity-traditions', as: ['curator'] },

  // The keepers' pages; a curator reaches the index and Support.
  { route: '/keepers', as: ['curator', 'keeper'] },
  { route: '/keepers/support', as: ['curator', 'keeper'] },
  { route: '/keepers/users', as: ['keeper'] },
  { route: '/keepers/privilege-changes', as: ['keeper'] },
  { route: '/keepers/invitations', as: ['keeper'] },
  { route: '/keepers/invitation-cards', as: ['keeper'] },
  { route: '/keepers/card-sign-ups', as: ['keeper'] },
  { route: '/keepers/business-cards', as: ['keeper'] },
  { route: '/keepers/documents', as: ['keeper'] },
  { route: '/keepers/documents/[key]', as: ['keeper'] },
  { route: '/keepers/help', as: ['keeper'] },
  { route: '/keepers/help/new', as: ['keeper'] },
  { route: '/keepers/help/[id]', as: ['keeper'] },

  // Staff help, which curators and keepers read.
  { route: '/help/staff', as: ['curator', 'keeper'] },
  { route: '/help/staff/[slug]', as: ['curator', 'keeper'] },
  { route: '/help/staff/[slug]/[child]', as: ['curator', 'keeper'] },
] as const satisfies readonly RouteScan[];

export const MODAL_SCANS = [
  // The shell, on any page.
  { id: 'support', source: 'src/components/SupportDialog/index.tsx', as: 'user' },
  { id: 'discard', source: 'src/components/Modal/discard.tsx', as: 'user' },
  {
    id: 'add-ingredient',
    source: 'src/components/AppShell/add-ingredient-button.tsx',
    as: 'steward',
  },

  // Signed out, over any public page.
  { id: 'sign-in', source: 'src/components/SignInDialog/index.tsx', as: 'signedOut' },

  // The account.
  { id: 'unlink-provider', source: 'src/components/ConfirmedAction/index.tsx', as: 'user' },
  { id: 'passkey', source: 'src/components/Passkeys/passkey-row.tsx', as: 'user' },
  { id: 'two-factor-warning', source: 'src/components/PasswordSection/two-factor.tsx', as: 'user' },
  { id: 'confirm-identity', source: 'src/components/ConfirmIdentity/index.tsx', as: 'user' },
  { id: 'my-request', source: 'src/components/SupportList/index.tsx', as: 'user' },

  // The help pages.
  { id: 'help-screenshot', source: 'src/components/HelpScreenshot/index.tsx', as: 'user' },

  // A coven's people.
  {
    id: 'member',
    source: 'src/app/(shell)/coven/[slug]/(people)/members/member-dialog.tsx',
    as: 'steward',
  },
  { id: 'invite', source: 'src/components/InviteDialog/index.tsx', as: 'steward' },
  { id: 'leave', source: 'src/components/LeaveWorkspaceButton/owner-exit.tsx', as: 'steward' },

  // A coven's ingredients.
  { id: 'filters', source: 'src/components/FacetPanel/shell.tsx', as: 'steward' },
  { id: 'stock', source: 'src/components/StockDialog/index.tsx', as: 'steward' },
  { id: 'quick-look', source: 'src/components/IngredientForm/quick-look.tsx', as: 'steward' },
  { id: 'entry-edit', source: 'src/components/IngredientEntry/entry-dialog.tsx', as: 'steward' },
  {
    id: 'entry-details',
    source: 'src/components/IngredientEntry/details-dialog.tsx',
    as: 'steward',
  },
  {
    id: 'entry-annotate',
    source: 'src/components/IngredientEntry/annotate-dialog.tsx',
    as: 'steward',
  },
  {
    id: 'annotate-picker',
    source: 'src/components/IngredientEntry/coven-pick-modal.tsx',
    as: 'steward',
  },
  {
    id: 'make-it-ours',
    source: 'src/components/IngredientEntry/cupboard-writes.tsx',
    as: 'steward',
  },
  {
    id: 'remove-from-cupboard',
    source: 'src/components/IngredientEntry/cupboard-writes.tsx',
    as: 'steward',
  },
  {
    id: 'edit-stock',
    source: 'src/components/IngredientEntry/coven-pick-modal.tsx',
    as: 'steward',
  },
  { id: 'delete-entry', source: 'src/components/IngredientEntry/delete-entry.tsx', as: 'steward' },
  { id: 'entry-summary', source: 'src/components/Combobox/entry.tsx', as: 'steward' },

  // A coven's grimoire.
  { id: 'spell-builder', source: 'src/components/SpellBuilder/spell-dialog.tsx', as: 'steward' },
  { id: 'spell-look', source: 'src/components/SpellRecipe/look-dialog.tsx', as: 'steward' },
  { id: 'spell-preview', source: 'src/components/SpellPreview/index.tsx', as: 'steward' },
  { id: 'delete-spell', source: 'src/components/SpellRecipe/delete-spell.tsx', as: 'steward' },
  {
    id: 'record-working-card',
    source: 'src/components/SpellCard/record-working.tsx',
    as: 'steward',
  },
  { id: 'record-working', source: 'src/components/RecordWorking/dialog.tsx', as: 'steward' },
  {
    id: 'complete-working',
    source: 'src/components/RecordWorking/complete-action.tsx',
    as: 'steward',
  },
  { id: 'date-field', source: 'src/components/DateField/popover.tsx', as: 'steward' },

  // Curation.
  {
    id: 'compendium-entry',
    source: 'src/app/(shell)/curator/compendium/compendium-dialog.tsx',
    as: 'curator',
  },
  { id: 'vocabulary-value', source: 'src/app/(shell)/curator/value-dialog.tsx', as: 'curator' },
  { id: 'vocabulary-group', source: 'src/app/(shell)/curator/group-dialog.tsx', as: 'curator' },

  // The keepers' pages.
  { id: 'support-request', source: 'src/components/SupportRequests/index.tsx', as: 'keeper' },
  { id: 'user', source: 'src/app/(shell)/keepers/(people)/users/user-dialog.tsx', as: 'keeper' },
  { id: 'user-confirm', source: 'src/components/ConfirmedAction/index.tsx', as: 'keeper' },
  { id: 'keeper-invite', source: 'src/components/AdminInvitations/invite-form.tsx', as: 'keeper' },
  { id: 'mint-cards', source: 'src/components/AdminCards/mint-form.tsx', as: 'keeper' },
  { id: 'card-attempts', source: 'src/components/AdminCards/attempts.tsx', as: 'keeper' },
  { id: 'date-range-field', source: 'src/components/DateField/popover.tsx', as: 'keeper' },
  { id: 'document-link', source: 'src/components/RichTextEditor/link-dialog.tsx', as: 'keeper' },
] as const satisfies readonly ModalScan[];

export type ScannedRoute = (typeof ROUTE_SCANS)[number]['route'];
export type ScannedModal = (typeof MODAL_SCANS)[number]['id'];

// Scans per test: small enough that `fullyParallel` can spread a person's scans over several workers and shards.
const SWEEP_CHUNK = 6;

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += SWEEP_CHUNK) out.push(items.slice(i, i + SWEEP_CHUNK));
  return out;
}

function planFor(
  kind: 'pages' | 'modals',
  persona: Persona,
  scans: readonly string[],
): SweepTest[] {
  const parts = chunks(scans);
  return parts.map((part, i) => ({
    title: `${kind} as ${persona}, part ${i + 1} of ${parts.length}`,
    kind,
    as: persona,
    scans: part,
  }));
}

/** The sweep's tests: one per run of pages or modals per person. Two-factor signs in an account of its own, so it sorts last. */
export const SWEEP_TESTS: readonly SweepTest[] = [
  ...[...new Set(ROUTE_SCANS.flatMap(({ as }) => as as readonly Persona[]))].flatMap((persona) =>
    planFor(
      'pages',
      persona,
      ROUTE_SCANS.filter(({ as }) => (as as readonly Persona[]).includes(persona)).map(
        ({ route }) => route,
      ),
    ),
  ),
  ...[...new Set(MODAL_SCANS.map(({ as }) => as as Persona))].flatMap((persona) =>
    planFor(
      'modals',
      persona,
      MODAL_SCANS.filter(({ as }) => as === persona)
        .map(({ id }) => id)
        .sort((a, b) => Number(a === 'two-factor-warning') - Number(b === 'two-factor-warning')),
    ),
  ),
];
