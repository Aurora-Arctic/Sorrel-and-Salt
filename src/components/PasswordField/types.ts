import type { translations } from '@zxcvbn-ts/language-en';
import type { ReactNode } from 'react';

export type PasswordPurpose = 'current' | 'new';

export interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  purpose: PasswordPurpose;
  error?: string;
  /** A sentence read before the field and named by it, as its description; the hint is for the rules of a new password. */
  note?: ReactNode;
  name?: string;
  required?: boolean;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  warning: string | undefined;
}

export type Warnings = typeof translations.warnings;
