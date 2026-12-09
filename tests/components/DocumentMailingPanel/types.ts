import type { DocumentMailingPanelProps } from '@/components/DocumentMailingPanel/types';

export type Overview = DocumentMailingPanelProps['overview'];

export type Mailing = Overview['open'][number];
