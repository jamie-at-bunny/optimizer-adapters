export function clampQuality(quality: number): number {
  return Math.min(100, Math.max(1, Math.round(quality)));
}
