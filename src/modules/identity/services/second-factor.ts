import 'server-only';
import { findHoldsPasskey } from '../../../db/repository';

export async function accountHoldsPasskey(userId: string): Promise<boolean> {
  return findHoldsPasskey(userId);
}
