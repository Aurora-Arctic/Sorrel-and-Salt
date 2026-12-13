import type { NextConfig } from 'next';

export type HeaderRules = Awaited<ReturnType<NonNullable<NextConfig['headers']>>>;
