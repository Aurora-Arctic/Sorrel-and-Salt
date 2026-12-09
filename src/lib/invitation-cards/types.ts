import type { Font } from '@pdf-lib/fontkit';

export interface CardSheetsInput {
  links: string[];
  batch: string;
  expiresAt: Date;
  /** Whether each page of fronts is followed by its page of backs; true when left out. */
  backs?: boolean;
}

export interface CardAssets {
  salt: Uint8Array;
  sorrel: Uint8Array;
  cormorant600: Uint8Array;
  lexend300: Uint8Array;
  lexend400: Uint8Array;
  lexend500: Uint8Array;
}

export interface FrontCopy {
  headline: string;
  tagline: string;
  howTo: string;
  admits: string;
}

export interface Table {
  tag: string;
  data: Uint8Array;
}

export type Cmyk = readonly [number, number, number, number];

export type Rgb = readonly [number, number, number];

export type FontKey = 'cormorant600' | 'lexend300' | 'lexend400' | 'lexend500';

export type CardFonts = Record<FontKey, Font>;

export interface TextItem {
  font: FontKey;
  size: number;
  letterSpacing: number;
  colour: string;
  x: number;
  baseline: number;
  text: string;
}

export interface PictureItem {
  picture: 'salt' | 'sorrel';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface QrItem {
  x: number;
  y: number;
  size: number;
}

export interface Block {
  font: FontKey;
  size: number;
  /** The line box height; `undefined` is CSS `line-height: normal`. */
  lineHeight?: number;
  letterSpacing?: number;
  colour: string;
  lines: string[];
}

// fontkit draws each outline from these commands, in font units with y up; its typings leave them out.
export interface PathCommands {
  commands: { command: string; args: number[] }[];
}

export type Polygon = number[];

/** One shape's outlines, filled together under the nonzero rule, so a ring's reversed inner outline is its hole. */
export type Shape = Polygon[];

export interface CodeShadows {
  x: number;
  y: number;
  width: number;
  height: number;
  columns: number;
  rows: number;
  coverage(link: string): Float32Array;
  mask(link: string): Uint8Array;
}

export interface Grid {
  left: number;
  top: number;
  columns: number;
  rows: number;
}

export interface TextStyle {
  font: Font;
  size: number;
  letterSpacing?: number;
}

/** So the PDF can put the difference in a TJ array. */
export interface GlyphAdvance {
  advance: number;
  kerned: number;
}
