import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { BackTo } from '@/components/BackLink';
import NarrowPanelPage from '@/components/NarrowPanelPage';
import Notice from '@/components/Notice';
import { PendingLink } from '@/lib/navigation';
import { pageTitle } from '@/lib/page-metadata';
import { hasPassword, requireSession } from '@/lib/request-session';
import { SECOND_FACTOR_TITLE } from './head';
import { SecondFactorTitle } from './title';

export const metadata: Metadata = pageTitle(SECOND_FACTOR_TITLE);

// It reads the account itself, so the address carries nothing (claude-docs/auth/two-factor.md, "Staff need a second step").
export default async function SecondFactorRequiredPage() {
  const session = await requireSession();
  if (!session.awaitingSecondFactor) redirect('/');
  // Two-factor needs a password, so an account without one is offered one first.
  const passwordHeld = await hasPassword();

  return (
    <NarrowPanelPage
      align="start"
      back={<BackTo href="/" label="the home page" />}
      title={<SecondFactorTitle />}
      lede="The Keepers and Curator areas change what everyone else reads. To open them, add two-factor authentication or a passkey to your account."
    >
      {!passwordHeld && (
        <Notice kind="plain">
          Your account has no password, and two-factor needs one. Set up a passkey, or set a
          password first.
        </Notice>
      )}
      <div className="form__actions">
        {passwordHeld ? (
          <>
            <PendingLink className="btn btn--solid" href="/account/sign-in#two-factor">
              Set Up Two-Factor
            </PendingLink>
            <PendingLink className="btn" href="/account/sign-in#passkeys">
              Set Up A Passkey
            </PendingLink>
          </>
        ) : (
          <>
            <PendingLink className="btn btn--solid" href="/account/sign-in#passkeys">
              Set Up A Passkey
            </PendingLink>
            <PendingLink className="btn" href="/account/sign-in">
              Set A Password
            </PendingLink>
          </>
        )}
      </div>
    </NarrowPanelPage>
  );
}
