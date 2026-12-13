import type { ReactElement } from 'react';
import PageHeader from '../PageHeader';
import type { WelcomeProps } from './types';
import { PendingLink } from '../../lib/navigation';
import { SITE_LEDE } from '../../lib/site';

// The session changes exactly one thing, the way in (claude-docs/components/welcome.md).

const Welcome = ({ landing }: WelcomeProps): ReactElement => (
  <div className="welcome">
    <PageHeader title="Sorrel & Salt" lede={SITE_LEDE} />
    <p className="welcome__gate">Every entry in the Compendium shows where its lore came from.</p>
    <p className="welcome__gate">
      Sorrel &amp; Salt is by invitation. Signing in gives you an account, but you need an
      invitation from someone who already uses it to get in.
    </p>
    <p className="welcome__gate">Come in and look round. The Compendium is open to all.</p>
    <p className="welcome__way-in">
      {landing ? (
        <PendingLink className="btn btn--solid" href={landing}>
          Continue
        </PendingLink>
      ) : (
        <PendingLink className="btn btn--solid" href="/sign-in" rel="nofollow">
          Sign In
        </PendingLink>
      )}
      {/* The compendium is public, so it is offered to everyone. */}
      <PendingLink className="btn btn--quiet" href="/compendium">
        Browse the Compendium
      </PendingLink>
    </p>
  </div>
);

export default Welcome;
