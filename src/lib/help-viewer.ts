import 'server-only';
import { getSession, sessionIsVerified } from './request-session';
import { curates } from './site-roles';
import type { HelpViewerOffers } from './types';

/**
 * Read per request by the help pages, beside their cached reads and never inside one, as the help text is cached for
 * every viewer under the tag `help` and these depend on who is asking (CLAUDE.md rule 6). The edit page itself still
 * refuses anyone but a keeper; this only decides what is drawn.
 */
export async function helpViewerOffers(): Promise<HelpViewerOffers> {
  const session = await getSession();
  if (!session || !(await sessionIsVerified())) return { staffHelp: false, edit: false };
  // The held role keeps the staff link for an account held back.
  return {
    staffHelp: curates(session.awaitingSecondFactor ?? session.role),
    edit: session.role === 'admin',
  };
}
