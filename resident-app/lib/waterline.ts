// Classic-vision water line finder, shared by the browser sensor page and the
// server route that reads frames from the Mosaico camera.

/** Per-row "looks like tinted water" score inside a vertical strip. */
export function scoreRows(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  x0frac = 0.42,
  x1frac = 0.58,
): Float32Array {
  const x0 = Math.floor(width * x0frac);
  const x1 = Math.max(x0 + 1, Math.floor(width * x1frac));
  const scores = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      sum += 255 - lum + sat * 0.5;
    }
    scores[y] = sum / (x1 - x0);
  }
  return scores;
}

/** First row from the top that starts `run` consecutive water-like rows. */
export function findWaterline(scores: Float32Array, threshold: number, run = 10): number | null {
  let streak = 0;
  for (let y = 0; y < scores.length; y++) {
    if (scores[y] > threshold) {
      streak++;
      if (streak >= run) return y - run + 1;
    } else {
      streak = 0;
    }
  }
  return null;
}

/** Row → cm using two calibration rows (empty = 0 cm, full = fullCm). */
export function rowToCm(y: number, emptyY: number, fullY: number, fullCm: number): number | null {
  if (emptyY === fullY) return null;
  const raw = ((emptyY - y) / (emptyY - fullY)) * fullCm;
  return Math.max(0, Math.min(fullCm * 1.5, raw));
}
