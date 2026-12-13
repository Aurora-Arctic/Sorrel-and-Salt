import type { SHAPES } from './shapes';

import type { StockDialogProps } from '../StockDialog/types';

export interface JarPart {
  el: 'rect' | 'circle' | 'path';
  paint: 'lid' | 'cork' | 'cloth' | 'facet';
  attrs: Readonly<Record<string, string | number>>;
}

export type JarShapeName =
  | 'hex'
  | 'mason'
  | 'apoth'
  | 'cork'
  | 'clip'
  | 'honey'
  | 'cloth'
  | 'erlen'
  | 'bottle'
  | 'flask'
  | 'vial';

export interface JarShape {
  full: number;
  body: string;
  lid: readonly JarPart[];
  extra?: readonly JarPart[];
  open?: boolean;
  sx?: number;
  ex?: number;
  shaded?: boolean;
  wave: readonly [number, number];
}

export interface HeldJar {
  id: string;
  quantity: number | null;
  unit: string | null;
  threshold: number | null;
}

export interface ShelfForm {
  variantId: string;
  form: string;
  jar: HeldJar | null;
}

export interface JarShelfProps {
  forms: readonly ShelfForm[];
  seed: string;
  edit?: StockDialogProps;
}

export type ShapeName = keyof typeof SHAPES;

/**
 * One boundary between two layers, as a wave: boundary `k` (0 is the flat, undrawn base) has phase
 * `k` and an amplitude alternating 0.8, 0.65, the same every render
 * (claude-docs/components/jar-shelf.md, "Contracts").
 */
export type Wave = { start: number; end: number; amp: number; segments: readonly Segment[] };

export type Segment = { from: number; to: number; cx: number; cy: number };

export interface Fill {
  level: number;
  mark: number | null;
}
