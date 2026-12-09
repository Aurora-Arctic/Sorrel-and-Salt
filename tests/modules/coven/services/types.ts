export interface CovenInvitationStateRow {
  id: string;
  workspace_id: string | null;
  role: string | null;
  email: string;
  token_hash: string;
  accepted_at: Date | null;
  revoked_at: Date | null;
  expires_at: Date;
  created_by: string;
  updated_by: string;
}

export type State = 'pending' | 'accepted' | 'revoked' | 'expired' | 'declined';

export type Mail = { to: string; subject: string; text: string; html: string };

export type Role = 'owner' | 'member' | 'viewer';
