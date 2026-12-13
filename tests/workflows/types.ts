export interface MailingSeed {
  status?: 'sending' | 'sent' | 'replaced' | 'paused';
  /** Seconds before now the mailing was started, which orders the queue. */
  startedSecondsAgo?: number;
  allSent?: boolean;
}

export type Stamps = {
  accepted_at?: Date;
  accepted_by?: string;
  revoked_at?: Date;
  expires_at?: Date;
};
