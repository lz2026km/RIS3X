export type SegmentationTarget = "nodule" | "bone" | "liver" | "lung";

export interface SeedPoint {
  x: number;
  y: number;
  z: number;
}
export interface Bbox3d {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}
export interface HistogramBin {
  rangeMin: number;
  rangeMax: number;
  count: number;
}
