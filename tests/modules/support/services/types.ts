import type { retentionDueStep as findRetentionDue } from '@/modules/support/jobs/support-retention-steps';

export type Opened = {
  supportRequest: {
    timeouts: { id: string; userId: string | null; liftedAt: string | null }[];
  } | null;
};

export type Viewed = {
  supportRequestByViewToken: {
    id: string;
    subject: string;
    message: string;
    status: string;
    about: string;
    sentAt: string;
    replies: { body: string; authorRole: string }[];
  } | null;
};

export type RetentionStage = Parameters<typeof findRetentionDue>[0];

export interface Seed {
  status?: 'open' | 'waiting_on_sender' | 'resolved' | 'closed';
  by?: string;
  assignedTo?: string | null;
  curatorVisible?: boolean;
  activity?: Date;
}

export type Mail = { to: string; subject: string; text: string; html: string };
