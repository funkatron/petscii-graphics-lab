/**
 * Redesign phase 6 spike (throwaway): a live animation monitor beside an editable canvas.
 *
 * Opt-in only: the editor loads this when the address has ?monitorSpike=1. It answers one question
 * on a physical iPad: can the monitor keep up while strokes stay smooth? Phase 6 either builds the
 * real Motion monitor from what this shows, or deletes this file and keeps the read-only preview.
 */

/** Keep only samples newer than `windowMs` before `now`. Samples are `{t, ...}` in time order. */
export function trimSamples(samples, now, windowMs) {
  let first = 0;
  while (first < samples.length && samples[first].t < now - windowMs) first++;
  return first ? samples.slice(first) : samples;
}

/**
 * Summary of the last window:
 * - pageFps: browser frames per second; worstGapMs: the longest pause between two frames
 * - monitorFps: new monitor pictures per second; expectedFps: pictures per second the animation asks for
 * - drawMs: average cost of one monitor picture
 * - inputLagMs / worstInputLagMs: time from a finger or pointer move on the canvas to the next frame
 */
export function summarize({ frames, draws, inputs }, windowMs, expectedFps) {
  const seconds = windowMs / 1000;
  let worstGapMs = 0;
  for (let i = 1; i < frames.length; i++) worstGapMs = Math.max(worstGapMs, frames[i].t - frames[i - 1].t);
  const drawMs = draws.length ? draws.reduce((sum, d) => sum + d.ms, 0) / draws.length : 0;
  const inputLagMs = inputs.length ? inputs.reduce((sum, d) => sum + d.ms, 0) / inputs.length : 0;
  const worstInputLagMs = inputs.reduce((worst, d) => Math.max(worst, d.ms), 0);
  return {
    pageFps: frames.length / seconds,
    worstGapMs,
    monitorFps: draws.length / seconds,
    expectedFps,
    drawMs,
    inputLagMs,
    worstInputLagMs,
  };
}

/** One line a person can read aloud or paste back into the chat. */
export function readoutText(summary, { everyFrame }) {
  const r = (n) => Math.round(n);
  const lines = [
    `Monitor ${r(summary.monitorFps)} fps` + (everyFrame ? ' (every frame)' : ` of ${r(summary.expectedFps)} needed`),
    `Page ${r(summary.pageFps)} fps · longest pause ${r(summary.worstGapMs)} ms`,
    `Picture ${summary.drawMs.toFixed(1)} ms · stroke lag ${r(summary.inputLagMs)} ms (worst ${r(summary.worstInputLagMs)})`,
  ];
  return lines.join('\n');
}

const WINDOW_MS = 2000;
const MONITOR_PX_PER_CELL = 8;

/**
 * @param {object} deps
 * @param {HTMLElement} deps.stage           Element the monitor floats in
 * @param {HTMLCanvasElement} deps.canvas    The editor canvas (for stroke timing)
 * @param {() => object} deps.source         A fresh animation snapshot (copies, not live arrays)
 * @param {(index: number, s: object) => object} deps.cells   animationCells
 * @param {(s: object) => number} deps.count                    animationCount
 * @param {(index: number, s: object) => number} deps.delay     animationDelay (ms)
 * @param {(context: CanvasRenderingContext2D, target: HTMLCanvasElement, cells: object) => void} deps.draw
 */
export function initMotionMonitorSpike({ stage, canvas, source, cells, count, delay, draw }) {
  const box = document.createElement('section');
  box.id = 'motionMonitorSpike';
  box.className = 'motion-monitor-spike';
  box.setAttribute('aria-label', 'Animation monitor test');
  box.innerHTML =
    '<canvas id="motionMonitorCanvas" aria-label="Animation monitor"></canvas>' +
    '<pre id="motionMonitorReadout" class="motion-monitor-readout"></pre>' +
    '<div class="motion-monitor-keys">' +
    '<button type="button" id="motionMonitorPause" aria-pressed="false">Pause</button>' +
    '<button type="button" id="motionMonitorEvery" aria-pressed="false">Every frame</button>' +
    '<button type="button" id="motionMonitorCopy">Copy results</button>' +
    '</div>';
  stage.append(box);
  const monitor = box.querySelector('#motionMonitorCanvas');
  const context = monitor.getContext('2d');
  const readout = box.querySelector('#motionMonitorReadout');
  const pauseKey = box.querySelector('#motionMonitorPause');
  const everyKey = box.querySelector('#motionMonitorEvery');

  let s = null;
  let start = performance.now();
  let paused = false;
  let everyFrame = false;
  let lastIndex = -1;
  let changed = true;
  let samples = { frames: [], draws: [], inputs: [] };
  let pendingInputs = [];
  let lastReadout = 0;
  let summary = summarize(samples, WINDOW_MS, 0);

  // A copy of the drawing and settings; the monitor plays this until the next snapshot.
  function snapshot() {
    s = source();
    monitor.width = s.W * MONITOR_PX_PER_CELL;
    monitor.height = s.H * MONITOR_PX_PER_CELL;
    changed = true;
  }
  snapshot();
  // The editor calls snapshot() after each edit settles (its autosave); settings changes come here too.
  addEventListener('change', () => requestAnimationFrame(snapshot), true);

  // Stroke lag: from a move on the canvas to the frame that follows it.
  canvas.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') pendingInputs.push(e.timeStamp); }, { passive: true });

  pauseKey.onclick = () => {
    paused = !paused;
    pauseKey.setAttribute('aria-pressed', String(paused));
    pauseKey.textContent = paused ? 'Play' : 'Pause';
    if (!paused) start = performance.now();
  };
  everyKey.onclick = () => {
    everyFrame = !everyFrame;
    everyKey.setAttribute('aria-pressed', String(everyFrame));
  };
  box.querySelector('#motionMonitorCopy').onclick = async () => {
    const text = 'Monitor spike · ' + navigator.userAgent + '\n' + readoutText(summary, { everyFrame });
    try { await navigator.clipboard.writeText(text); readout.textContent = 'Copied.\n' + readout.textContent; }
    catch { readout.textContent = text; }
  };

  function frameIndex(now) {
    const n = count(s);
    let time = (now - start) % (s.seconds * 1000);
    let index = 0;
    while (index < n - 1 && time >= delay(index, s)) { time -= delay(index, s); index++; }
    return index;
  }

  function tick(now) {
    samples.frames.push({ t: now });
    for (const t of pendingInputs) samples.inputs.push({ t: now, ms: now - t });
    pendingInputs = [];
    if (!paused && s) {
      const index = frameIndex(now);
      if (everyFrame || changed || index !== lastIndex) {
        const before = performance.now();
        draw(context, monitor, cells(index, s));
        samples.draws.push({ t: now, ms: performance.now() - before });
        lastIndex = index;
        changed = false;
      }
    }
    samples = {
      frames: trimSamples(samples.frames, now, WINDOW_MS),
      draws: trimSamples(samples.draws, now, WINDOW_MS),
      inputs: trimSamples(samples.inputs, now, WINDOW_MS),
    };
    if (now - lastReadout > 500) {
      const expected = s ? count(s) / s.seconds : 0;
      summary = summarize(samples, WINDOW_MS, expected);
      readout.textContent = readoutText(summary, { everyFrame });
      monitor.dataset.drawn = String(Number(monitor.dataset.drawn || 0) + samples.draws.length);
      lastReadout = now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  return { snapshot, summary: () => summary };
}
