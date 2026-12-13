export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Frame {
  present: boolean;
  visible: boolean;
  opacity: number;
  running: boolean;
}

export type Piece = 'callout' | 'badge';

export interface IndexEntry {
  id: string;
  type: string;
  tags?: string[];
}
