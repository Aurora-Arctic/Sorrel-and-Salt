import type { AutosaveOptions } from '@/lib/autosave';

// What an autosaving form does and when: claude-docs/autosave.md.

export type Draft = { title: string };

export type Props = Partial<AutosaveOptions<Draft>> & { value: Draft };
