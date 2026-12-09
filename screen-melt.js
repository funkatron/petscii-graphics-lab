/**
 * Screen melt (Movement): whole columns slide off the picture one after another,
 * then fall back into place from the other edge.
 *
 * One movement cycle:
 *   0.00–0.20  hold   the picture stays as drawn
 *   0.20–0.55  melt   columns accelerate out of the picture (gravity, p²)
 *   0.55–0.60  gap    the picture is empty, so the melt reads as finished
 *   0.60–1.00  return columns drop back in and settle (ease-out), meeting the hold
 *
 * Columns start at different times. Drip pattern chooses that order, and
 * Stagger (`waveAmplitude`) sets how far apart the first and last column start.
 * Cells move as whole glyphs with their inks; nothing wraps. Every frame is a
 * plain grid, so native PRG/D64 output plays the same sampled frames as the GIF.
 */

export const SCREEN_MELT_EFFECT = 'screen-melt';
export const MELT_PATTERNS = ['drips', 'sweep', 'center', 'edges'];
export const MELT_DIRECTIONS = ['down', 'up'];

const HOLD_END = 0.2;
const MELT_END = 0.55;
const RETURN_START = 0.6;
/** Stagger 100% lets the last column start this far into its segment. */
const MAX_STAGGER = 0.6;

function hash01(n) {
  let h = Math.imul((n + 1) ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x165667b1);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Start order for each column, 0 (first) to 1 (last). Deterministic for a given width. */
export function meltColumnDelays(W, pattern = 'drips') {
  const delays = new Float64Array(W);
  if (W <= 1) {
    return delays;
  }
  const last = W - 1;
  if (pattern === 'sweep') {
    for (let x = 0; x < W; x++) {
      delays[x] = x / last;
    }
    return delays;
  }
  if (pattern === 'center' || pattern === 'edges') {
    // Even widths have two middle columns; both count as the centre.
    const middle = last / 2;
    const nearest = Math.abs(Math.floor(middle) - middle);
    const span = middle - nearest;
    for (let x = 0; x < W; x++) {
      const distance = span === 0 ? 0 : (Math.abs(x - middle) - nearest) / span;
      delays[x] = pattern === 'center' || span === 0 ? distance : 1 - distance;
    }
    return delays;
  }
  // Drips: a random walk, as in the classic DOOM wipe, so neighbouring columns start
  // close together and the edge looks like dripping paint rather than noise.
  let value = 0;
  let low = 0;
  let high = 0;
  for (let x = 0; x < W; x++) {
    if (x > 0) {
      value += hash01(x) * 2 - 1;
    }
    delays[x] = value;
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  const span = high - low;
  for (let x = 0; x < W; x++) {
    delays[x] = span === 0 ? 0 : (delays[x] - low) / span;
  }
  return delays;
}

function columnProgress(t, delay, stagger) {
  return Math.min(1, Math.max(0, (t - stagger * delay) / (1 - stagger)));
}

/**
 * Whole-cell vertical offset per column for one phase. Positive values move
 * toward the melt direction; |offset| >= H means the column is out of view.
 */
export function meltColumnOffsets(phase, source) {
  const W = source.W;
  const H = source.H;
  const offsets = new Int16Array(W);
  const p = ((phase % 1) + 1) % 1;
  if (p < HOLD_END) {
    return offsets;
  }
  const delays = meltColumnDelays(W, source.meltPattern ?? 'drips');
  const stagger = MAX_STAGGER * ((source.waveAmplitude ?? 100) / 100);
  if (p >= MELT_END && p < RETURN_START) {
    return offsets.fill(H);
  }
  const melting = p < MELT_END;
  const t = melting
    ? (p - HOLD_END) / (MELT_END - HOLD_END)
    : (p - RETURN_START) / (1 - RETURN_START);
  for (let x = 0; x < W; x++) {
    const progress = columnProgress(t, delays[x], stagger);
    if (melting) {
      offsets[x] = Math.round(progress * progress * H);
    } else {
      const eased = 1 - (1 - progress) * (1 - progress);
      offsets[x] = Math.round(eased * H) - H;
    }
  }
  return offsets;
}

export function screenMeltFrame(phase, source) {
  const {W, H} = source;
  const cells = Array(W * H).fill('');
  const inks = source.inks.slice();
  const sign = (source.scrollDirection ?? 'down') === 'up' ? -1 : 1;
  const offsets = meltColumnOffsets(phase, source);
  for (let x = 0; x < W; x++) {
    const shift = offsets[x] * sign;
    if (Math.abs(shift) >= H) {
      continue;
    }
    for (let y = 0; y < H; y++) {
      const destY = y + shift;
      if (destY < 0 || destY >= H) {
        continue;
      }
      const from = y * W + x;
      const to = destY * W + x;
      cells[to] = source.grid[from];
      inks[to] = source.inks[from];
    }
  }
  return {cells, inks};
}
