'use client';

import { usePendingNavigation } from '../../lib/navigation';
import { type ReactElement, useState } from 'react';
import { passkey as passkeyActions } from '../../lib/auth-client';
import { settled } from '../../lib/auth-call';
import type { AccountPasskey } from '../../lib/types';
import { useSecurityCheck } from '../ConfirmIdentity/use-security-check';
import BusyButton from '../BusyButton';
import { useClickFeedback } from '../ClickFeedback';
import { useAnnounce } from '../ClickFeedback/status-region';
import { passkeyLabel } from './label';
import { PasskeyRow } from './passkey-row';
import { notDone } from '../../lib/graphql-failure';
import { REMOVE_FAILED, RENAME_FAILED, refusal } from './refusal';
import type { PasskeysProps } from './types';

// Every call is the passkey plugin's own route (claude-docs/components/passkeys.md).

const ADD = 'Add a Passkey';
export const LIST_FAILED = notDone('The passkey was added, but the list', 'loaded', {
  next: 'Reload the page.',
});
export const ADD_FAILED = 'No passkey was added. Try again, or add one from another device.';

const listed = (rows: readonly { id: string; name?: string | null; createdAt: Date | string }[]) =>
  rows.map(({ id, name, createdAt }): AccountPasskey => ({
    id,
    name: name ?? null,
    createdAt: new Date(createdAt).toISOString(),
  }));

const Passkeys = ({ passkeys, fresh = true, ways }: PasskeysProps): ReactElement => {
  const [rows, setRows] = useState(passkeys);
  const [adding, setAdding] = useState(false);
  const { refresh } = usePendingNavigation();
  const announce = useAnnounce();
  const add = useClickFeedback({ name: ADD });
  const securityCheck = useSecurityCheck({ fresh, ways });

  const handleAdd = async (): Promise<void> => {
    if (adding) return;
    add.report(undefined);
    securityCheck.before(() => void addPasskey());
  };

  const addPasskey = async (): Promise<void> => {
    setAdding(true);
    // A cancelled prompt answers `error`; a dropped connection throws. Both say so.
    const result = await settled(passkeyActions.addPasskey());
    if (
      securityCheck.retryIfStale(
        (result?.error as { code?: string } | null | undefined)?.code,
        () => void addPasskey(),
      )
    ) {
      setAdding(false);
      return;
    }
    const listing = result?.error
      ? undefined
      : await passkeyActions.listUserPasskeys().catch(() => undefined);
    setAdding(false);
    if (!listing?.data) {
      add.report(result?.error ? ADD_FAILED : LIST_FAILED);
      return;
    }
    setRows(listed(listing.data));
    refresh();
    announce('A passkey was added to your account.');
  };

  const handleRename = async (target: AccountPasskey, name: string) => {
    const result = await settled(passkeyActions.updatePasskey({ id: target.id, name }));
    if (result?.error) return refusal(result.error.code, RENAME_FAILED);
    setRows((current) => current.map((row) => (row.id === target.id ? { ...row, name } : row)));
    refresh();
    announce(`${passkeyLabel(target.name)} was renamed ${name}.`);
    return undefined;
  };

  const handleRemove = async (target: AccountPasskey): Promise<void> => {
    const result = await settled(passkeyActions.deletePasskey({ id: target.id }));
    if (result?.error) throw new Error(refusal(result.error.code, REMOVE_FAILED));
    setRows((current) => current.filter((row) => row.id !== target.id));
    refresh();
    announce(`${passkeyLabel(target.name)} was removed from your passkeys.`);
  };

  return (
    <div className="passkeys">
      {securityCheck.check}
      {rows.length === 0 ? (
        <p className="meta">No passkeys yet.</p>
      ) : (
        <ul className="passkeys__list" aria-label="Passkeys">
          {rows.map((row) => (
            <PasskeyRow
              key={row.id}
              passkey={row}
              onRename={(name) => handleRename(row, name)}
              onRemove={() => handleRemove(row)}
            />
          ))}
        </ul>
      )}
      <div className="passkeys__add">
        {/* Not `disabled` while busy, which would drop the focus a failure's callout is placed against. */}
        <BusyButton
          ref={add.anchorRef}
          className="btn"
          busy={adding}
          busyLabel="Adding"
          aria-disabled={adding || undefined}
          onClick={() => void handleAdd()}
        >
          {ADD}
        </BusyButton>
        {/* oxlint-disable-next-line react/refs -- the callback ref and handlers come from a hook and are only handed to the DOM, never read while rendering */}
        {add.feedback}
      </div>
    </div>
  );
};

export default Passkeys;
