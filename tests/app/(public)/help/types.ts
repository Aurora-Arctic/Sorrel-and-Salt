import type { Metadata } from 'next';

export type Kind = 'faq' | 'article' | 'guide' | 'term';

export type Audience = 'public' | 'staff' | 'keeper';

export type Mod = { default: (props?: unknown) => Promise<unknown> } & {
  metadata?: Metadata;
  generateMetadata?: (props: unknown) => Promise<Metadata>;
};
