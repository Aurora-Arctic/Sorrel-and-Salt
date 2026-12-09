export interface Enrolment {
  totpURI: string;
  backupCodes: string[];
}

export interface Refusal {
  alert?: string;
  password?: string;
  code?: string;
}

export type Warning = { title: string; yes: string; no: string; go: () => void };
