export interface MailingSeed {
  status?: 'sending' | 'sent' | 'replaced' | 'paused';
  sent?: number;
  sentAt?: 'today' | 'yesterday';
  startedSecondsAgo?: number;
}
