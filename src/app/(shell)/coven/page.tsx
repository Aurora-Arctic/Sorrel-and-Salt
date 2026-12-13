import type { Metadata } from 'next';
import { pageTitle } from '@/lib/page-metadata';
import { redirect } from 'next/navigation';
import Notice from '@/components/Notice';
import { NEW_COVEN_PATH, covenPath } from '@/lib/coven-path';
import PageHeader from '@/components/PageHeader';
import { PendingLink } from '@/lib/navigation';
import { requireSession } from '@/lib/request-session';
import { firstReachable } from '@/lib/shell-home';
import { ACCOUNT_INVITATIONS_PATH } from '@/lib/sign-in';
import { viewerOf } from '@/lib/viewer';
import SupportLink from '@/components/SupportLink';
import PageFrame from '@/components/PageFrame';

export const metadata: Metadata = pageTitle('Your Coven');

// The post-sign-in landing for someone with no return path. A member goes into the first coven they can open; one who
// may create a coven is offered the create page; anyone else is told how to get in. The right is read
// from the row via `viewerOf`, as accepting an invitation sets it mid-session.
export default async function CovenLandingPage() {
  await requireSession();
  const { viewer, workspaces } = await viewerOf();

  const first = firstReachable(workspaces);
  if (first) redirect(covenPath(first.slug));

  const pending = viewer.pendingInvitations;

  const title = viewer.canCreate ? 'Start a Coven' : 'Join a Coven';

  return (
    <PageFrame narrow>
      <section className="page-frame__section" aria-label={title}>
        <PageHeader
          id="coven-landing-heading"
          eyebrow="Welcome"
          title={title}
          lede={
            viewer.canCreate
              ? 'You are not in a coven yet, but the hearth is laid: start one of your own and invite others to it.'
              : 'Your account is ready. Sorrel & Salt is by invitation, so the next step is to join a coven.'
          }
        />
        {pending > 0 && (
          <Notice kind="success" className="page-frame__notice">
            {pending === 1
              ? 'You have an invitation waiting. '
              : `You have ${pending} invitations waiting. `}
            <PendingLink href={ACCOUNT_INVITATIONS_PATH}>See your invitations</PendingLink>
          </Notice>
        )}
        {viewer.canCreate ? (
          <p>
            <PendingLink className="btn btn--solid" href={NEW_COVEN_PATH}>
              Create Coven
            </PendingLink>
          </p>
        ) : pending > 0 ? (
          <p>
            Accept an invitation on your account page, or through the link in the email that came
            with it, then you go straight into that coven. Accepting one also lets you start a coven
            of your own.
          </p>
        ) : (
          <p>
            Ask someone who already uses Sorrel &amp; Salt to invite you. An invitation sent to the
            address on this account shows up on your account page, or you can open the link they
            email you instead. Once you accept, your coven opens here. If you would rather start a
            coven of your own, a Keeper must approve that. If you are stuck,{' '}
            <SupportLink>Support</SupportLink> can help.
          </p>
        )}
      </section>
    </PageFrame>
  );
}
