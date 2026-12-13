import { type ReactElement, useId } from 'react';
import LocalTime from '../LocalTime';
import type { SupportThreadEntry } from './types';

const THREAD_TITLE = 'Thread';

// `headingLevel` follows the title above it: 3 under a dialog’s title, 2 on a page whose only heading above is its h1.
const SupportThread = ({
  entries,
  headingLevel = 3,
}: {
  entries: readonly SupportThreadEntry[];
  headingLevel?: 2 | 3;
}): ReactElement => {
  const headingId = useId();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section aria-label={THREAD_TITLE}>
      <Heading id={headingId} className="support-detail__thread-title">
        {THREAD_TITLE}
      </Heading>
      <ol className="support-detail__thread">
        {entries.map((entry) => (
          <li key={entry.id} className="support-detail__entry">
            <div className="support-detail__meta">
              {entry.name && <strong>{entry.name}</strong>}
              {entry.tag !== undefined && (
                <span className="support-detail__tag">
                  {entry.internal ? (
                    <>
                      {entry.tag} · <span className="support-detail__internal">Internal</span>
                    </>
                  ) : (
                    entry.tag
                  )}
                </span>
              )}
              <LocalTime at={entry.at} short="minute" />
            </div>
            <p>{entry.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default SupportThread;
