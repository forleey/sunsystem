// Bound postprocessing cost by physical pixels, independent of monitor DPR.
export const MAX_RENDER_PIXELS = 1920 * 1080;

export function pixelRatioForBudget(width, height, requested, maxPixels = MAX_RENDER_PIXELS) {
  if (![width, height, requested, maxPixels].every(Number.isFinite)
      || width <= 0 || height <= 0 || requested <= 0 || maxPixels <= 0) return 1;
  return Math.min(requested, Math.sqrt(maxPixels / (width * height)));
}
