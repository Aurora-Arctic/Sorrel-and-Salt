export interface CreateInvitationResult {
  createInvitation: {
    id: string;
    email: string;
    role: 'viewer' | 'member';
    workspace: { id: string } | null;
    audit: { createdBy: string };
  };
}

export type Renamed = { renameWorkspace: { id: string; name: string; slug: string } | null };

export type Rolls = {
  me: {
    memberships: {
      workspace: {
        id: string;
        members: { edges: { node: { role: string; user: { id: string; name: string } } }[] };
      };
    }[];
  };
};

export type History = {
  workspace: {
    memberPauses: {
      edges: {
        node: {
          note: string | null;
          setBy: { id: string; name: string | null };
          liftedBy: { id: string; name: string | null } | null;
        };
      }[];
    };
  } | null;
};

export type Paused = { pauseMemberAccess: { id: string } | null };
