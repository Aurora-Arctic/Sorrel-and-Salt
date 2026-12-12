'use client';

import { usePendingNavigation } from '../../lib/navigation';
import type { ReactElement } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { notDone } from '../../lib/graphql-failure';
import BusyButton from '../BusyButton';
import { useGuardedAction } from '../ClickFeedback/use-guarded-action';
import Notice from '../Notice';
import ConfirmedAction from '../ConfirmedAction';
import type { PauseControlProps } from './types';

export const KEEPER_CHANGES_NOT_RESUMED = notDone('Keeper changes', 'resumed', { plural: true });
export const KEEPER_CHANGES_NOT_PAUSED = notDone('Keeper changes', 'paused', { plural: true });

// The primary keeper's switch on keeper grants and revokes: a warning while paused and the control
// that flips it. Every keeper sees the warning; only the primary keeper is shown the control. Pause asks first; Resume acts at once. The service is the guard
// (claude-docs/components/user-list.md).

const PauseAdminRoleChangesDocument = graphql(`
  mutation PauseAdminRoleChanges {
    pauseAdminRoleChanges
  }
`);

const ResumeAdminRoleChangesDocument = graphql(`
  mutation ResumeAdminRoleChanges {
    resumeAdminRoleChanges
  }
`);

const STATES = {
  paused: {
    state:
      // Short: who may still act is the switch's tip.
      'Keeper changes are paused.',
    label: 'Resume Keeper Changes',
    done: 'Keeper changes are resumed.',
    fallback: KEEPER_CHANGES_NOT_RESUMED,
    busy: 'Resuming',
    // Red and full size like Pause, so the control
    // keeps its look as it flips.
    buttonClass: 'btn btn--destructive',
    send: () => graphqlRequest(ResumeAdminRoleChangesDocument),
  },
  open: {
    state: undefined,
    label: 'Pause Keeper Changes',
    done: 'Keeper changes are paused.',
    fallback: KEEPER_CHANGES_NOT_PAUSED,
    busy: 'Pausing',
    // Big and red: it stops every other keeper.
    buttonClass: 'btn btn--destructive',
    send: () => graphqlRequest(PauseAdminRoleChangesDocument),
  },
} as const;

/** Whom a pause stops, asked before it is sent. */
const PAUSE_QUESTION =
  'Pause Keeper changes? Until you resume them, no other Keeper can grant or revoke the Keeper role, approve or revoke coven creation, or invite a Keeper.';

const PauseControl = ({ paused, canToggle }: PauseControlProps): ReactElement => {
  const { refresh } = usePendingNavigation();
  const copy = STATES[paused ? 'paused' : 'open'];
  const { anchorRef, run, pending, announce, feedback } = useGuardedAction({
    name: copy.label,
    fallback: copy.fallback,
    action: async () => {
      await copy.send();
      announce(copy.done);
      // Busy until the re-read page states the other state.
      refresh();
    },
  });

  return (
    <div className="user-list__pause">
      {/* The page's statement that changes are paused, as a warning.
          Quiet, a status rather than an alert, as every notice
          of a state here is, so it is found by its role rather than its
          words; the switch is remounted by the refresh after a flip, so it
          arrives with the page and is read in its order rather than
          announced. */}
      {copy.state && (
        <Notice kind="warn" quiet className="user-list__pause-state">
          {copy.state}
        </Notice>
      )}
      {!canToggle ? null : paused ? (
        <>
          {/* Held by aria-disabled rather than disabled while the change is
              out, so the focus stays on it and a refusal is read with the
              focus where it was, as Stop Impersonating's is. */}
          <BusyButton
            ref={anchorRef}
            className={copy.buttonClass}
            aria-disabled={pending || undefined}
            busy={pending}
            busyLabel={copy.busy}
            onClick={() => void run()}
          >
            {copy.label}
          </BusyButton>
          {feedback}
        </>
      ) : (
        <ConfirmedAction
          label={copy.label}
          accessibleName={copy.label}
          openClass={copy.buttonClass}
          title={copy.label}
          question={PAUSE_QUESTION}
          busy={copy.busy}
          confirmClass={copy.buttonClass}
          announcement={copy.done}
          send={copy.send}
          fallback={copy.fallback}
        />
      )}
    </div>
  );
};

export default PauseControl;
