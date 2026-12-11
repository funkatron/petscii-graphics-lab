/**
 * Reassemble (Movement): every glyph leaves its place, then flies home and settles.
 *
 * One movement cycle:
 *   0.00–0.15  hold    the picture stays as drawn
 *   0.15–0.45  out     glyphs accelerate away from home (ease-in)
 *   0.45–0.55  apart   glyphs rest at their targets
 *   0.55–1.00  home    glyphs fly back and slow down as they land (ease-out), meeting the hold
 *
 * Style chooses the targets:
 *   scatter  a random cell inside the canvas
 *   explode  straight out from the center, past the edges (the canvas empties)
 *   gather   a small cluster around the center (the picture implodes, then blooms back)
 *
 * Stagger (`waveAmplitude`) spreads start times so glyphs leave and land one after another.
 * Glyphs move as whole cells with their inks. When two land on one cell, the glyph nearer
 * home wins, so the picture reads as settling. Every frame is a plain grid, so native
 * PRG/D64 output plays the same sampled frames as the GIF.
 */

export const REASSEMBLE_EFFECT = 'reassemble';
export const REASSEMBLE_STYLES = ['scatter', 'explode', 'gather'];

const HOLD_END = 0.15;
const OUT_END = 0.45;
const HOME_START = 0.55;
/** Stagger 100% lets the last glyph start this far into its segment. */
const MAX_STAGGER = 0.6;

function hash01(n) {
  let h = Math.imul((n + 1) ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x165667b1);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Where a glyph goes while apart. Deterministic for a given canvas, cell and style. */
export function reassembleTarget(index, W, H, style = 'scatter') {
  const x = index % W;
  const y = Math.floor(index / W);
  const cx = (W - 1) / 2;
  const cy = (H - 1) / 2;
  if (style === 'explode') {
    let dx = x - cx;
    let dy = y - cy;
    if (dx === 0 && dy === 0) {
      const angle = hash01(index * 3 + 1) * Math.PI * 2;
      dx = Math.cos(angle);
      dy = Math.sin(angle);
    }
    const length = Math.hypot(dx, dy);
    // Far enough that every glyph is out of view, a little further for some so they don't move as one ring.
    const reach = Math.max(W, H) * (1.1 + 0.5 * hash01(index * 3 + 2));
    return {x: x + dx / length * reach, y: y + dy / length * reach};
  }
  if (style === 'gather') {
    const angle = hash01(index * 3 + 1) * Math.PI * 2;
    const radius = Math.max(1, Math.min(W, H) / 4) * Math.sqrt(hash01(index * 3 + 2));
    return {x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius};
  }
  return {x: Math.floor(hash01(index * 3 + 1) * W), y: Math.floor(hash01(index * 3 + 2) * H)};
}

function glyphProgress(t, delay, stagger) {
  return Math.min(1, Math.max(0, (t - stagger * delay) / (1 - stagger)));
}

/**
 * Fractional distance of each occupied cell from home for one phase: 0 = home, 1 = at target.
 * Returned as an array aligned with the grid (empty cells are 0).
 */
export function reassembleAway(phase, source) {
  const away = new Float64Array(source.W * source.H);
  const p = ((phase % 1) + 1) % 1;
  if (p < HOLD_END) {
    return away;
  }
  if (p >= OUT_END && p < HOME_START) {
    return away.fill(1);
  }
  const stagger = MAX_STAGGER * ((source.waveAmplitude ?? 100) / 100);
  const leaving = p < OUT_END;
  const t = leaving ? (p - HOLD_END) / (OUT_END - HOLD_END) : (p - HOME_START) / (1 - HOME_START);
  for (let i = 0; i < away.length; i++) {
    const progress = glyphProgress(t, hash01(i * 7 + 3), stagger);
    away[i] = leaving ? progress * progress : (1 - progress) * (1 - progress);
  }
  return away;
}

export function reassembleFrame(phase, source) {
  const {W, H} = source;
  const cells = Array(W * H).fill('');
  const inks = source.inks.slice();
  const style = source.reassembleStyle ?? 'scatter';
  const away = reassembleAway(phase, source);
  const placed = [];
  for (let i = 0; i < source.grid.length; i++) {
    if (source.grid[i] === '') {
      continue;
    }
    const homeX = i % W;
    const homeY = Math.floor(i / W);
    const target = reassembleTarget(i, W, H, style);
    const x = Math.round(homeX + (target.x - homeX) * away[i]);
    const y = Math.round(homeY + (target.y - homeY) * away[i]);
    if (x < 0 || x >= W || y < 0 || y >= H) {
      continue;
    }
    placed.push({to: y * W + x, from: i, away: away[i]});
  }
  // Farthest from home first, so glyphs that have landed (or are landing) end on top.
  placed.sort((a, b) => b.away - a.away || a.from - b.from);
  for (const {to, from} of placed) {
    cells[to] = source.grid[from];
    inks[to] = source.inks[from];
  }
  return {cells, inks};
}
