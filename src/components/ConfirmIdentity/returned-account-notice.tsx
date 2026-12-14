'use client';

import { type ReactElement, useRef, useSyncExternalStore } from 'react';
import { takeCheckedAccount } from '../../lib/checked-account';
import Notice from '../Notice';

export const DIFFERENT_ACCOUNT =
  'The provider signed in as a different account, so this page now shows that account.';

// Read once per mount and kept: the read clears the key, so a later render would lose the notice.
const noop = (): (() => void) => () => {};

const ReturnedAccountNotice = ({ userId }: { userId: string }): ReactElement | null => {
  const read = useRef<{ left: string | null } | null>(null);
  const left = useSyncExternalStore(
    noop,
    () => {
      read.current ??= { left: takeCheckedAccount() };
      return read.current.left;
    },
    () => null,
  );
  const different = left !== null && left !== userId;

  return different ? (
    <Notice kind="warn" block>
      {DIFFERENT_ACCOUNT}
    </Notice>
  ) : null;
};

export default ReturnedAccountNotice;
