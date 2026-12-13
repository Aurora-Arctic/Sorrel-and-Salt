export interface MailingSeed {
  status?: 'sending' | 'sent';
  startedSecondsAgo?: number;
  allSent?: boolean;
}
