import type { Metadata } from 'next';

export type Page = (props?: unknown) => Promise<unknown>;

export type VersionMetadata = (props: { params: Promise<{ number: string }> }) => Promise<Metadata>;
