import type { ReactElement } from 'react';
import type { EmptyStateProps } from './types';

// What a list draws with nothing in it, as a status region: the sentence, an optional explanation beneath
// it and an optional one thing to do next. `page` is a whole list that is empty, centred; `compact` is a
// table or a card section, left-aligned at body size (claude-docs/components/empty-state.md).

const EmptyState = ({
  label,
  size = 'page',
  children,
  detail,
  action,
  quiet = false,
}: EmptyStateProps): ReactElement => (
  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- holds paragraphs and an action, which <output> may not
  <div
    role={quiet ? undefined : 'status'}
    aria-label={quiet ? undefined : label}
    className={`empty-state empty-state--${size}`}
  >
    <p className="empty-state__text">{children}</p>
    {detail && <p className="empty-state__detail">{detail}</p>}
    {action && <div className="empty-state__action">{action}</div>}
  </div>
);

export default EmptyState;
