'use client';

import { useState } from 'react';
import { failureMessage } from '../../lib/graphql-failure';
import { useClickFeedback } from './index';
import type { GuardedActionOptions, GuardedAction } from './types';

/**
 * A button's action with the click feedback around it: a press while one is out does nothing, the
 * last failure is cleared as the next run starts, and a failure drops the busy state and is reported
 * in the callout under the control. The control uses `aria-disabled`, not `disabled`, while pending,
 * so the focus stays where the callout is placed.
 */
export function useGuardedAction({
  name,
  action,
  resetWhenDone = false,
  state,
  fallback,
}: GuardedActionOptions): GuardedAction {
  const [own, setOwn] = useState(false);
  const [failed, setFailed] = useState(false);
  const { anchorRef, report, announce, feedback } = useClickFeedback({ name });
  const pending = state ? state.pending : own;
  const setPending = state ? state.setPending : setOwn;

  const run = async (): Promise<void> => {
    if (pending) return;
    setPending(true);
    setFailed(false);
    report(undefined);
    let failure: string | void;
    try {
      failure = await action();
    } catch (error) {
      failure = failureMessage(error, fallback);
    }
    if (failure !== undefined) {
      setFailed(true);
      report(failure);
    }
    if (failure !== undefined || resetWhenDone) setPending(false);
  };

  return { run, pending, failed, anchorRef, announce, feedback };
}
