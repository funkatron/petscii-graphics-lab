/**
 * Game of Life (Movement): the drawing erodes under Life rules, then regrows.
 *
 * Life cannot run backwards, so the loop plays the generations forward and then the same
 * generations in reverse. It always ends exactly on the drawing:
 *   0.00–0.10  hold     generation 0 (the drawing)
 *   0.10–0.50  erode    generations 1 … G
 *   0.50–0.60  rest     generation G
 *   0.60–1.00  regrow   generations G … 0
 *
 * A cell is alive when it holds a visible glyph. Empty cells and blank glyphs (space, screen
 * codes 32 and 96 in either character set) count as dead, as do cells outside the canvas.
 * A newborn cell copies the most common (glyph, ink) among its living neighbours
 * (ties: first in N, W, E, S, NW, NE, SW, SE order), so new growth keeps the drawing's texture.
 * Survivors keep their own glyph and ink. Generations G come from `waveAmplitude` (10–100% → 4–32).
 * Every frame is a plain grid, so native PRG/D64 output plays the same sampled frames as the GIF.
 */

export const LIFE_EFFECT = 'life';
export const LIFE_RULES = ['conway', 'highlife', 'maze'];

// Birth and survival neighbour counts (B/S notation).
const RULES = {
  conway: {birth: [3], survive: [2, 3]},
  highlife: {birth: [3, 6], survive: [2, 3]},
  maze: {birth: [3], survive: [1, 2, 3, 4, 5]},
};

// Blank glyphs: screen codes 32 and 96 draw nothing in both character sets (atlas IDs +256 for bank 1).
const BLANK_GLYPHS = new Set([32, 96, 288, 352]);
export const lifeAlive = (glyph) => glyph !== '' && !BLANK_GLYPHS.has(glyph);

const HOLD_END = 0.1;
const ERODE_END = 0.5;
const REGROW_START = 0.6;
// Neighbour offsets in tie-break order.
const NEIGHBOURS = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

/** Generations per loop for a Generations (`waveAmplitude`) percent. */
export function lifeGenerations(source) {
  return Math.max(4, Math.round(32 * (source.waveAmplitude ?? 100) / 100));
}

/** Samples per movement cycle: one frame per generation during erode and regrow. */
export function lifeSamples(source) {
  return Math.ceil(lifeGenerations(source) / (ERODE_END - HOLD_END));
}

/** One Life step. `cells` uses '' for dead; returns new {cells, inks}. */
export function lifeStep(cells, inks, W, H, rule = 'conway') {
  const {birth, survive} = RULES[rule] ?? RULES.conway;
  const nextCells = Array(W * H).fill('');
  const nextInks = inks.slice();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const at = y * W + x;
      let count = 0;
      const votes = new Map();
      let best = null;
      let bestVotes = 0;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        const n = ny * W + nx;
        if (!lifeAlive(cells[n])) continue;
        count++;
        const key = cells[n] + ':' + inks[n];
        const v = (votes.get(key) ?? 0) + 1;
        votes.set(key, v);
        if (v > bestVotes) {
          bestVotes = v;
          best = n;
        }
      }
      if (lifeAlive(cells[at])) {
        if (survive.includes(count)) {
          nextCells[at] = cells[at];
          nextInks[at] = inks[at];
        }
      } else if (birth.includes(count)) {
        nextCells[at] = cells[best];
        nextInks[at] = inks[best];
      }
    }
  }
  return {cells: nextCells, inks: nextInks};
}

// Generations are computed once per drawing and setting, not once per frame.
const cache = new Map();
const CACHE_SIZE = 4;

/** Generations 0 … G for a source (index 0 is the drawing). */
export function lifeHistory(source) {
  const {W, H} = source;
  const rule = source.lifeRule ?? 'conway';
  const G = lifeGenerations(source);
  const key = [W, H, rule, G, source.grid.join(','), source.inks.join(',')].join('|');
  const hit = cache.get(key);
  if (hit) return hit;
  const history = [{cells: source.grid.slice(), inks: source.inks.slice()}];
  for (let g = 1; g <= G; g++) {
    const last = history[g - 1];
    history.push(lifeStep(last.cells, last.inks, W, H, rule));
  }
  cache.set(key, history);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
  return history;
}

/** Which generation a phase shows. */
export function lifeGeneration(phase, source) {
  const G = lifeGenerations(source);
  const p = ((phase % 1) + 1) % 1;
  if (p < HOLD_END) return 0;
  // The epsilon keeps sample phases like 0.15 from rounding down a whole generation.
  if (p < ERODE_END) return Math.min(G, 1 + Math.floor((p - HOLD_END) / (ERODE_END - HOLD_END) * G + 1e-9));
  if (p < REGROW_START) return G;
  return Math.max(0, G - 1 - Math.floor((p - REGROW_START) / (1 - REGROW_START) * G + 1e-9));
}

export function lifeFrame(phase, source) {
  const frame = lifeHistory(source)[lifeGeneration(phase, source)];
  return {cells: frame.cells.slice(), inks: frame.inks.slice()};
}
