import 'server-only';
import { BOOTSTRAP_USER_ID } from '../../../db/bootstrap';
import { Forbidden } from '../../../lib/errors';

// The system user is never a person, and its steward seat in the demo coven is what keeps the last-owner guard from ever binding an
// admin there, so no removal or role change may reach it.

/** The refusal for a removal or role change aimed at the system user. */
export const SYSTEM_SEAT_REFUSAL = "The system user's seat cannot be changed.";

/** @throws {Forbidden} `userId` is the system user. */
export function assertNotSystemSeat(userId: string): void {
  if (userId === BOOTSTRAP_USER_ID) throw new Forbidden(SYSTEM_SEAT_REFUSAL);
}
