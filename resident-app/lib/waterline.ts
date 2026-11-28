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
      if (streak >= run) {
        const line = y - run + 1;
        // Dark from the very top means the strip is not looking at the gauge at all.
        return line === 0 ? null : line;
      }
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

/** Rotate an RGBA image by 90 (counter-clockwise) or 270 degrees. 0 returns the input. */
export function rotateRgba(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  degrees: 0 | 90 | 270,
): { data: Uint8Array; width: number; height: number } {
  if (degrees === 0) return { data: rgba instanceof Uint8Array ? rgba : new Uint8Array(rgba), width, height };
  const out = new Uint8Array(rgba.length);
  const W = height, H = width; // rotated size
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      // 90° CCW: the right edge of the source becomes the top of the output.
      const nx = degrees === 90 ? y : height - 1 - y;
      const ny = degrees === 90 ? width - 1 - x : x;
      const dst = (ny * W + nx) * 4;
      out[dst] = rgba[src]; out[dst + 1] = rgba[src + 1]; out[dst + 2] = rgba[src + 2]; out[dst + 3] = 255;
    }
  }
  return { data: out, width: W, height: H };
}

/** Threshold halfway between the lightest and darkest rows (robust percentiles). */
export function autoThreshold(scores: Float32Array): number {
  const sorted = Array.from(scores).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.1)];
  const hi = sorted[Math.floor(sorted.length * 0.9)];
  return (lo + hi) / 2;
}
