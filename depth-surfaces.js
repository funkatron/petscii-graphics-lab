import {depthPhase} from './depth-phase.js';

function wrapIndex(n, size) {
  return (n % size + size) % size;
}

function perspectiveStrength(distance, heightPercent) {
  if (heightPercent === 1) {
    return distance;
  }
  return 1 + (distance - 1) * heightPercent;
}

/**
 * Rows of a Perspective floor that stay as drawn.
 * `floorHorizon` is a fraction of picture height. Zero keeps the old full-height floor.
 */
function stillHorizonRows(source) {
  if (source.effect !== 'perspective-floor') {
    return 0;
  }
  const fraction = source.floorHorizon ?? 0;
  if (typeof fraction !== 'number' || !Number.isFinite(fraction) || fraction <= 0) {
    return 0;
  }
  return Math.min(source.H - 1, Math.floor(fraction * source.H));
}

/** Repeating whole-cell depth textures (floor, road, tunnel); glyphs stay unscaled. */
export function depthSurfaceFrame(phase, source) {
  const travel = depthPhase(phase, source.depthWaveShape);
  const alongDepth = (source.depthTravel === 'away' ? -1 : 1) * travel;
  const heightPercent = (source.waveAmplitude ?? 100) / 100;
  const spacing = 50 / (source.waveLength ?? 50);
  const stillRows = stillHorizonRows(source);
  const floorRows = source.H - stillRows;
  const cells = Array(source.W * source.H).fill('');
  const inks = source.inks.slice();

  for (let y = 0; y < source.H; y++) {
    for (let x = 0; x < source.W; x++) {
      const destination = y * source.W + x;
      if (y < stillRows) {
        cells[destination] = source.grid[destination];
        inks[destination] = source.inks[destination];
        continue;
      }
      const u = (x + 0.5) / source.W;
      const v = (y - stillRows + 0.5) / floorRows;
      let textureX;
      let textureY;

      if (source.effect === 'tunnel-flight') {
        const nx = (2 * x + 1 - source.W) / source.W;
        const ny = (2 * y + 1 - source.H) / source.H;
        const radius = Math.hypot(nx, ny);
        if (radius < 0.12) {
          continue;
        }
        textureX = (Math.atan2(ny, nx) / (2 * Math.PI) + 0.5) * source.W * spacing;
        textureY = (
          perspectiveStrength(Math.min(8, 0.7 / radius), heightPercent) * spacing + alongDepth
        ) * source.H;
      } else {
        const distance = v;
        const depth = perspectiveStrength(Math.min(8, 0.6 / v), heightPercent);
        let lateral = u - 0.5;

        if (source.effect === 'curved-road') {
          const bend = 0.18 * heightPercent
            * Math.sin(alongDepth * 2 * Math.PI + depth * spacing * 0.7)
            * (1 - distance);
          const halfWidth = Math.max(0.5 / source.W, 0.12 + 0.32 * distance);
          lateral -= bend;
          if (Math.abs(lateral) > halfWidth) {
            continue;
          }
          lateral = lateral / (2 * halfWidth);
        }

        textureX = (0.5 + lateral * depth * spacing) * source.W;
        textureY = (depth * spacing + alongDepth) * floorRows;
      }

      const rowCount = stillRows > 0 ? floorRows : source.H;
      const rowOffset = stillRows > 0 ? stillRows : 0;
      const sourceIndex = (rowOffset + wrapIndex(Math.floor(textureY), rowCount)) * source.W
        + wrapIndex(Math.floor(textureX), source.W);
      cells[destination] = source.grid[sourceIndex];
      inks[destination] = source.inks[sourceIndex];
    }
  }
  return {cells, inks};
}
