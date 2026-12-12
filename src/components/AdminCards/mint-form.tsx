'use client';

import { hasText } from '@/lib/text';
import { type FormEvent, type ReactElement, useId, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { MS_PER_DAY } from '../../lib/duration';
import { graphqlRequest } from '../../lib/graphql-client';
import { useFormSend } from '../../lib/use-form-send';
import { expiryOfDay, isoDayInUtc } from '../../lib/utc';
import {
  FieldShell,
  FormActions,
  PlainDateField,
  PlainTextField,
  SwitchField,
  fieldDescription,
  usePlainProblems,
} from '../Field';
import { DiscardQuestion, RouteModal, useDiscardGuard } from '../Modal';
import Notice from '../Notice';
import MintedCards from './minted';
import { fieldMessage, notDone } from '../../lib/graphql-failure';
import type { MintedBatch } from './types';
import {
  CARDS_PER_SHEET,
  DEFAULT_EXPIRY_DAYS,
  MAX_NOTE_LENGTH,
  MAX_SHEETS_PER_BATCH,
} from '../../lib/invitation-cards/limits';
import type { MintFieldsProps, MintFormProps } from './types';

export const CARDS_NOT_MINTED = notDone('The cards', 'minted', { plural: true });

// The answer carries each token once, so the modal then shows the codes and stays until closed; closing re-reads the tab.

const CreateInvitationCardsDocument = graphql(`
  mutation CreateInvitationCards(
    $sheets: Int!
    $expiresAt: DateTime!
    $beta: Boolean!
    $note: String
  ) {
    createInvitationCards(sheets: $sheets, expiresAt: $expiresAt, beta: $beta, note: $note) {
      batchId
      expiresAt
      tokens
    }
  }
`);

const SHEETS_HINT = `A Letter sheet holds ${CARDS_PER_SHEET} cards.`;

const NOTE_HINT =
  'Shown to Keepers beside the batch on the Invitation Cards tab, and searchable there.';

export const MINT_TITLE = 'Mint Cards';

export const SHEETS_REQUIRED = 'Enter how many sheets to mint, like 3';

/** A day as an expiry: the end of that day in UTC-12, so the card lasts through its printed day everywhere. */
const expiryOf = (day: string): string => expiryOfDay(day).toISOString();

const dayFromNow = (days: number): string => isoDayInUtc(new Date(Date.now() + days * MS_PER_DAY));

/** The day after today in UTC: the service refuses an expiry at or before now. */
const earliestDay = (): string => dayFromNow(1);

const defaultDay = (): string => dayFromNow(DEFAULT_EXPIRY_DAYS);

/** A decimal count is rounded to the nearest whole sheet, not refused. */
const wholeSheets = (text: string): string => {
  const sheets = Number(text);
  return hasText(text) && Number.isFinite(sheets) && !Number.isInteger(sheets)
    ? String(Math.round(sheets))
    : text;
};

const sheetsOf = (typed: string): number | undefined => {
  const text = wholeSheets(typed);
  const sheets = Number(text);
  return hasText(text) && Number.isInteger(sheets) ? sheets : undefined;
};

const sheetsRefusal = (text: string): string | undefined => {
  if (!hasText(text)) return undefined;
  const sheets = sheetsOf(text);
  const inRange = sheets !== undefined && sheets >= 1 && sheets <= MAX_SHEETS_PER_BATCH;
  return inRange ? undefined : `A batch is from 1 to ${MAX_SHEETS_PER_BATCH} sheets`;
};

const totalOf = (text: string): string | undefined => {
  const sheets = sheetsOf(text);
  if (sheets === undefined) return undefined;
  return `${sheets * CARDS_PER_SHEET} cards`;
};

const FIELDS = ['sheets', 'expiresAt', 'note'] as const;

const MintFields = ({ close }: MintFieldsProps): ReactElement => {
  const sheetsId = useId();
  const [sheets, setSheets] = useState('');
  const [first] = useState(defaultDay);
  const [day, setDay] = useState(first);
  const [printBacks, setPrintBacks] = useState(true);
  const [note, setNote] = useState('');
  const [beta, setBeta] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const { sending: minting, failure, setFailure, send } = useFormSend(FIELDS);
  const [minted, setMinted] = useState<MintedBatch>();
  const { formRef, shown, edited, refuse } = usePlainProblems(['sheets'], failure);
  const [totalRow, setTotalRow] = useState<HTMLDivElement | null>(null);
  const sheetsField = fieldDescription({
    id: sheetsId,
    hint: SHEETS_HINT,
    error: sheetsRefusal(sheets) ?? shown.sheets,
  });
  const { aria: sheetsAria, ...sheetsShell } = sheetsField;

  // Anything typed or changed is a change; once minted the codes are what a way out would lose, until the PDF is saved.
  const discard = useDiscardGuard(
    minted ? !downloaded : sheets !== '' || day !== first || note !== '' || beta,
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wanted = sheetsOf(sheets);
    if (wanted === undefined || sheetsRefusal(sheets)) {
      setSheets(wholeSheets(sheets));
      refuse({ sheets: SHEETS_REQUIRED });
      setFailure({});
      return;
    }
    await send(async () => {
      const answer = await graphqlRequest(CreateInvitationCardsDocument, {
        sheets: wanted,
        expiresAt: expiryOf(day),
        beta,
        note: note.trim() || undefined,
      });
      setMinted(answer.createInvitationCards);
    }, CARDS_NOT_MINTED);
  }

  if (minted) {
    return (
      <MintedCards
        batch={minted}
        printBacks={printBacks}
        guard={discard}
        onDownloaded={() => setDownloaded(true)}
        onDone={close}
      />
    );
  }

  return (
    <form ref={formRef} className="form" noValidate onSubmit={(event) => void submit(event)}>
      <p>
        Each card admits one signed-in account, once. After minting, the only copy of the cards is
        the PDF you download; it cannot be made again.
      </p>
      {failure.alert && <Notice kind="error">{failure.alert}</Notice>}
      <div className="admin-cards__when">
        <FieldShell
          label="Number of Sheets"
          required
          hint={SHEETS_HINT}
          {...sheetsShell}
          errorInto={totalRow}
          after={
            // The refusal takes the total line's place, so the row keeps its height.
            <div
              ref={setTotalRow}
              className={`admin-cards__total${sheetsShell.error ? ' admin-cards__total--error' : ''}`}
            >
              {!sheetsShell.error && <span aria-live="polite">{totalOf(sheets)}</span>}
            </div>
          }
        >
          <input
            id={sheetsShell.controlId}
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SHEETS_PER_BATCH}
            name="sheets"
            step={1}
            placeholder={`1 to ${MAX_SHEETS_PER_BATCH}`}
            aria-required
            {...sheetsAria}
            value={sheets}
            disabled={minting}
            onChange={(event) => {
              setSheets(event.target.value);
              edited('sheets');
            }}
            onBlur={() => setSheets(wholeSheets)}
          />
        </FieldShell>
        <PlainDateField
          label="Expires On"
          required
          value={day}
          min={earliestDay()}
          disabled={minting}
          onChange={setDay}
          error={fieldMessage(failure, 'expiresAt')}
        />
      </div>
      <PlainTextField
        name="note"
        label="Note"
        hint={NOTE_HINT}
        multiline
        rows={3}
        placeholder="Add a Note"
        limit={MAX_NOTE_LENGTH}
        value={note}
        disabled={minting}
        error={fieldMessage(failure, 'note')}
        onChange={setNote}
      />
      <div className="admin-cards__switches">
        <SwitchField
          label="Print Backs"
          name="backs"
          value="1"
          checked={printBacks}
          disabled={minting}
          onChange={setPrintBacks}
        />
        <SwitchField
          label="Beta Testers"
          name="beta"
          value="1"
          checked={beta}
          disabled={minting}
          onChange={setBeta}
        />
      </div>
      <FormActions
        noun="Cards"
        label="Mint Cards"
        busyLabel="Minting"
        dirty
        submitting={minting}
        holdCancel
        onCancel={() => discard.request(close)}
      />
      {discard.asking && <DiscardQuestion guard={discard} />}
    </form>
  );
};

// The tab's one modal place, rendered whether or not `?mint` is open, so the press shows it at once.
const MintForm = ({ open, closeHref }: MintFormProps): ReactElement => (
  <RouteModal
    closeHref={closeHref}
    content={
      open
        ? { heading: { title: MINT_TITLE }, body: (close) => <MintFields close={close} /> }
        : undefined
    }
  />
);

export default MintForm;
