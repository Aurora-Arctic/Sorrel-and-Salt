import { useRef, useState } from 'react';
import ConfirmIdentity from '.';
import type { SecurityCheck, SignInWays } from './types';

/** Puts the Confirm It's You check before a change Better Auth allows only on a session younger than its `freshAge`. */
export function useSecurityCheck({
  fresh = true,
  ways,
}: {
  fresh?: boolean;
  ways?: SignInWays;
}): SecurityCheck {
  const [open, setOpen] = useState(false);
  const waiting = useRef<() => void>(undefined);

  const ask = (action: () => void): void => {
    waiting.current = action;
    setOpen(true);
  };

  const check =
    open && ways ? (
      <ConfirmIdentity
        ways={ways}
        onClose={() => setOpen(false)}
        onConfirmed={() => {
          setOpen(false);
          waiting.current?.();
        }}
      />
    ) : null;

  return {
    check,
    before: (action) => (!fresh && ways ? ask(action) : action()),
    retryIfStale: (code, action) => {
      if (code !== 'SESSION_NOT_FRESH' || !ways) return false;
      ask(action);
      return true;
    },
  };
}
