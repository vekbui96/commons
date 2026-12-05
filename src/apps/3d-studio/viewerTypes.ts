/** Types shared by StlViewer.tsx and the lazily loaded viewer3d.ts (no three.js here). */

/** CSS colour strings, read from the tokens at runtime (never literals). */
export interface ViewerColors {
  model: string;
  grid: string;
  measure: string;
}

/** Model extents in STL units (millimetres). */
export interface ModelSize {
  x: number;
  y: number;
  z: number;
}

export interface Viewer {
  /** Parses a binary or ASCII STL, frames it and returns its size. */
  load(buffer: ArrayBuffer): ModelSize;
  reset(): void;
  /** < 1 zooms in, > 1 out. */
  zoom(factor: number): void;
  /** Measure mode: click two points on the model; the callback gets the distance in mm (null after one point). */
  setMeasure(on: boolean, callback: (mm: number | null) => void): void;
  setColors(colors: ViewerColors): void;
  /** A PNG data URL of the current frame. */
  snapshot(): string;
  dispose(): void;
}
