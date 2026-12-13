import type { KeeperOpenedUser } from '@/modules/identity';
import { userHeading } from './user-heading';
import type { OpenedUser } from './types';

/** The opened user as the modal draws them: the service's answer, headed by their name and address. */
export function openedUserOf(opened: KeeperOpenedUser): OpenedUser {
  return { heading: userHeading(opened.user), ...opened };
}
