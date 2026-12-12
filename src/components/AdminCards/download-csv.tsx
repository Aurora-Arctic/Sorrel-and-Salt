'use client';

import type { ReactElement } from 'react';
import BusyButton from '../BusyButton';
import { useGuardedAction } from '../ClickFeedback/use-guarded-action';
import { notDone } from '../../lib/graphql-failure';
import { saveFile } from '../../lib/save-file';

export const CSV_NOT_DOWNLOADED = notDone('The CSV', 'downloaded');

// Download CSV: reads the arrivals as one string through GraphQL, then hands it to the browser as a file. The button stays enabled while busy, so it keeps the focus; a second press does nothing. A failure
// is the button's click feedback, so it is read where the press was, not in the heading's action slot.

const DownloadCsv = ({
  read,
  empty = false,
}: {
  read: () => Promise<string>;
  /** The list has no row, so there is nothing to download. */
  empty?: boolean;
}): ReactElement => {
  const {
    anchorRef,
    run,
    pending: busy,
    feedback,
  } = useGuardedAction({
    name: 'Download CSV',
    resetWhenDone: true,
    fallback: CSV_NOT_DOWNLOADED,
    action: async () => {
      const csv = await read();
      saveFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'card-sign-ups.csv');
    },
  });

  return (
    <>
      <BusyButton
        ref={anchorRef}
        className="btn btn--solid"
        busy={busy}
        disabled={empty}
        busyLabel="Preparing"
        onClick={() => void run()}
      >
        Download CSV
      </BusyButton>
      {feedback}
    </>
  );
};

export default DownloadCsv;
