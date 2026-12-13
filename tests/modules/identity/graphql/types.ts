interface ListedUserNode {
  id: string;
  name: string;
  email: string;
  role: string;
  canCreateWorkspace: boolean;
  emailVerified: boolean;
  providers: string[];
  hasPasskey: boolean;
  audit: { createdAt: string };
}

export interface UsersQueryResult {
  users: {
    edges: { cursor: string; node: ListedUserNode }[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}

export interface GrantedUserResult {
  grantWorkspaceCreation: { id: string; canCreateWorkspace: boolean };
}

export interface RevokedUserResult {
  revokeWorkspaceCreation: { id: string; canCreateWorkspace: boolean };
}

export interface SetUserRoleResult {
  setUserRole: { id: string; role: string; canCreateWorkspace: boolean };
}

interface LedgerUser {
  id: string;
  name: string;
}

interface PrivilegeChangeNode {
  id: string;
  subject: LedgerUser | null;
  privilege: string;
  change: string;
  via: string;
  note: string | null;
  actor: LedgerUser | null;
  audit: { createdAt: string };
}

export interface PrivilegeChangesResult {
  privilegeChanges: {
    edges: { cursor: string; node: PrivilegeChangeNode }[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}

export interface CreateAdminInvitationResult {
  createAdminInvitation: {
    id: string;
    email: string;
    siteRole: 'curator' | 'admin' | null;
    note: string | null;
    expiresAt: string;
    audit: { createdBy: string };
  };
}

export interface AcceptInvitationResult {
  acceptInvitation: { id: string; acceptedAt: string };
}

export interface AcceptInvitationByIdResult {
  acceptInvitationById: { id: string; acceptedAt: string };
}

export interface DeclineInvitationByIdResult {
  declineInvitationById: { id: string; declinedAt: string; acceptedAt: string | null };
}

export interface Minted {
  createInvitationCards: { batchId: string; expiresAt: string; tokens: string[] };
}

export type Arg = {
  name: string;
  type: { kind: string; name: string | null; ofType: { name: string } | null };
};

export type Paused = { pauseUserAccess: { id: string } | null };

export interface SupportAssigneesQueryResult {
  supportAssignees: {
    edges: { cursor: string; node: { id: string; name: string } }[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}
