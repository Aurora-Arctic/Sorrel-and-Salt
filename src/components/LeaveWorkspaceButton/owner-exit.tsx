'use client';

import { useLeaveCoven } from '../../lib/navigation';
import { type ReactElement, useId, useRef, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { failureMessage, notDone } from '../../lib/graphql-failure';
import BusyButton from '../BusyButton';
import { ComboboxTypeahead } from '../Combobox/typeahead';
import DeleteWorkspaceButton from '../DeleteWorkspaceButton';
import { FieldShell, fieldDescription, RadioGroupField } from '../Field';
import { WORKSPACE_ROLE_ACCESS, workspaceRoleLabel } from '../MemberList/roles';
import { ModalButton } from '../Modal';
import Notice from '../Notice';
import { LeaveWorkspaceDocument } from './documents';
import type { OwnerExitProps, WayOut } from './types';
import type { Report } from './types';

export const stewardMadeButNotLeft = (name: string, next = 'Try again.'): string =>
  `${name} is now a Steward, but you did not leave the coven. ${next}`;

export const STEWARD_NOT_MADE = notDone('The member', 'made a Steward');

// The only steward's Leave: a dialog asking whether to hand the coven over or delete it.
// Promote-then-leave is two requests in that order so a failed leave leaves two stewards, never none
// (claude-docs/components/leave-workspace-button.md).

const PromoteSuccessorDocument = graphql(`
  mutation PromoteSuccessor($workspaceId: ID!, $userId: ID!, $role: WorkspaceRole!) {
    updateMemberRole(workspaceId: $workspaceId, userId: $userId, role: $role) {
      role
    }
  }
`);

const OwnerExit = ({ workspaceId, name, successors }: OwnerExitProps): ReactElement => (
  // The button is always enabled, so nobody concludes they are stuck, and
  // ModalButton takes the focus back to it however the dialog closes.
  <ModalButton label="Leave Coven" className="btn" title="Leave Coven">
    {(close) => (
      <ExitDialog workspaceId={workspaceId} name={name} successors={successors} onCancel={close} />
    )}
  </ModalButton>
);

/**
 * The dialog's body. Promote and Leave's refusal is a plain notice at its top, not a callout
 * over the dialog; Delete says its own on a line above the buttons. Its own component, so the
 * refusal goes when the dialog closes.
 */
const ExitDialog = ({
  workspaceId,
  name,
  successors,
  onCancel,
}: OwnerExitProps & { onCancel: () => void }): ReactElement => {
  const [failure, setFailure] = useState<string>();
  return (
    <>
      {failure && <Notice kind="error">{failure}</Notice>}
      {successors.length === 0 ? (
        <SoleMember workspaceId={workspaceId} name={name} onCancel={onCancel} />
      ) : (
        <Options
          workspaceId={workspaceId}
          name={name}
          successors={successors}
          onCancel={onCancel}
          report={setFailure}
        />
      )}
    </>
  );
};

const SoleMember = ({
  workspaceId,
  name,
  onCancel,
}: Pick<OwnerExitProps, 'workspaceId' | 'name'> & {
  onCancel: () => void;
}): ReactElement => (
  <>
    <p>
      Leave <strong>{name}</strong>? You are its only member, so leaving would leave it with no one.
      Deleting it is the way out.
    </p>
    <Notice kind="warn" quiet>
      Nothing is destroyed, but only an administrator with database access can restore it.
    </Notice>
    <div className="modal__actions">
      <DeleteWorkspaceButton workspaceId={workspaceId} name={name} inModal onlyOwner />
      <button className="btn btn--quiet" type="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  </>
);

const Options = ({
  workspaceId,
  name,
  successors,
  onCancel,
  report,
}: OwnerExitProps & { onCancel: () => void; report: Report }): ReactElement => {
  const leaveCoven = useLeaveCoven();
  const id = useId();
  const [missing, setMissing] = useState(false);
  const ownerBox = useRef<HTMLInputElement>(null);
  const ownerField = fieldDescription({
    id: `${id}-owner`,
    error: missing ? 'Choose who becomes the Steward' : undefined,
  });
  const only = successors.length === 1 ? successors[0] : undefined;
  const [way, setWay] = useState<WayOut>('hand');
  const [picked, setPicked] = useState(only?.userId ?? '');
  const [sending, setSending] = useState(false);

  async function handOverAndLeave() {
    // Enabled while empty, so the press says what is missing rather than the button saying nothing.
    if (!picked) {
      setMissing(true);
      ownerBox.current?.focus();
      return;
    }
    setSending(true);
    report(undefined);
    const successor = successors.find(({ userId }) => userId === picked);
    try {
      await graphqlRequest(PromoteSuccessorDocument, {
        workspaceId,
        userId: picked,
        role: 'owner',
      });
    } catch (error) {
      setSending(false);
      report(failureMessage(error, STEWARD_NOT_MADE));
      return;
    }
    try {
      await graphqlRequest(LeaveWorkspaceDocument, { workspaceId });
    } catch (error) {
      setSending(false);
      // Said plainly: the first half happened and stands.
      report(stewardMadeButNotLeft(successor?.name ?? 'They', failureMessage(error, 'Try again.')));
      return;
    }
    // The coven is closed to this user now, so the page cannot be read again.
    leaveCoven();
  }

  return (
    <>
      <p>
        Leave <strong>{name}</strong>? It needs a Steward, so choose what happens to it.
      </p>
      <RadioGroupField
        legend="What Happens to the Coven?"
        name={`${id}-way`}
        options={[
          {
            value: 'hand',
            label: only ? `Hand It to ${only.name}` : 'Hand It to Another Member',
            description: 'They become a Steward first, then you leave.',
          },
          {
            value: 'delete',
            label: 'Delete Coven',
            description:
              'Closes it for every other member as well. Only an administrator with database access can restore it.',
          },
        ]}
        value={way}
        // Held still while the hand-over is out, without redrawing as disabled.
        onChange={(next) => !sending && setWay(next)}
      />
      {way === 'hand' && !only && (
        <FieldShell label="New Steward" required {...ownerField}>
          <ComboboxTypeahead
            id={ownerField.controlId}
            label="New Steward"
            labelId={ownerField.labelId}
            required
            value={picked}
            inputRef={ownerBox}
            aria-invalid={ownerField.aria['aria-invalid']}
            aria-describedby={ownerField.aria['aria-describedby']}
            onChange={(userId) => {
              if (sending) return;
              setPicked(userId);
              if (userId) setMissing(false);
            }}
            placeholder="Search Members"
            choices={successors.map(({ userId, name: member, role }) => ({
              value: userId,
              label: member,
              qualifier: { text: workspaceRoleLabel(role), detail: WORKSPACE_ROLE_ACCESS[role] },
            }))}
          />
        </FieldShell>
      )}
      <div className="modal__actions">
        {way === 'hand' ? (
          <BusyButton
            className="btn btn--solid"
            disabled={sending}
            busy={sending}
            busyLabel="Handing Over"
            onClick={() => void handOverAndLeave()}
          >
            Promote and Leave
          </BusyButton>
        ) : (
          <DeleteWorkspaceButton workspaceId={workspaceId} name={name} inModal onlyOwner />
        )}
        <button className="btn btn--quiet" type="button" disabled={sending} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
};

export default OwnerExit;
