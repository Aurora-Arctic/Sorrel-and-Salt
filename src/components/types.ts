import type { StoryObj } from '@storybook/nextjs-vite';
import type { ReactNode } from 'react';

/** A story with no arguments of its own. */
export type Story = StoryObj;

/** A story whose `state` arg picks one of its preview states. */
export type StateStory = StoryObj<{ state?: ReactNode }>;
