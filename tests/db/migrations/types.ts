export interface Agreed {
  agreed_terms_version: number | null;
  agreed_disclaimer_version: number | null;
  agreed_ethics_version: number | null;
}

export interface Fields {
  title?: string;
  accessed?: string;
}

export interface HelpStamps {
  title: string;
  body: string;
  created_by: string;
  updated_by: string;
  deleted_at: string | null;
  deleted_by: string | null;
}
