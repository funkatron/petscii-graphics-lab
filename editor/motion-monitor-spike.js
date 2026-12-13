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
 * - drawingPauseMs: the longest pause between frames while a stroke was in progress
 * `inputs` and `drawingGaps` cover a longer window than the rest (see DRAWING_WINDOW_MS).
 */
export function summarize({ frames, draws, inputs, drawingGaps = [] }, windowMs, expectedFps) {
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
    drawingPauseMs: drawingGaps.reduce((worst, d) => Math.max(worst, d.ms), 0),
  };
}

/** One line a person can read aloud or paste back into the chat. */
export function readoutText(summary, { everyFrame }) {
  const r = (n) => Math.round(n);
  const lines = [
    `Monitor ${r(summary.monitorFps)} fps` + (everyFrame ? ' (every frame)' : ` of ${r(summary.expectedFps)} needed`),
    `Page ${r(summary.pageFps)} fps · longest pause ${r(summary.worstGapMs)} ms`,
    `Picture ${summary.drawMs.toFixed(1)} ms`,
    `While drawing (last 30 s): stroke lag ${r(summary.inputLagMs)} ms (worst ${r(summary.worstInputLagMs)}) · longest pause ${r(summary.drawingPauseMs ?? 0)} ms`,
  ];
  return lines.join('\n');
}

/**
 * Name the browser and device from what the browser reports. iPad Safari presents itself as a Mac,
 * so a "Macintosh" with touch points is reported as an iPad; Safari's version follows iPadOS's.
 */
export function describeDevice({ userAgent = '', platform = '', maxTouchPoints = 0 }) {
  const ipadAsMac = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  const ios = /\b(iPad|iPhone|iPod)\b/.exec(userAgent);
  const device = ipadAsMac ? 'iPad (Safari reports a Mac)' : ios ? ios[1] : /Android/.test(userAgent) ? 'Android' : /Mac/.test(platform) ? 'Mac' : /Win/.test(platform) ? 'Windows PC' : /Linux/.test(platform) ? 'Linux' : platform || 'Unknown';
  const browser =
    (/Edg\/([\d.]+)/.exec(userAgent) && 'Edge ' + /Edg\/([\d.]+)/.exec(userAgent)[1]) ||
    (/CriOS\/([\d.]+)/.exec(userAgent) && 'Chrome for iOS ' + /CriOS\/([\d.]+)/.exec(userAgent)[1]) ||
    (/FxiOS\/([\d.]+)/.exec(userAgent) && 'Firefox for iOS ' + /FxiOS\/([\d.]+)/.exec(userAgent)[1]) ||
    (/Firefox\/([\d.]+)/.exec(userAgent) && 'Firefox ' + /Firefox\/([\d.]+)/.exec(userAgent)[1]) ||
    (/Chrome\/([\d.]+)/.exec(userAgent) && 'Chrome ' + /Chrome\/([\d.]+)/.exec(userAgent)[1]) ||
    (/Version\/([\d.]+).*Safari/.exec(userAgent) && 'Safari ' + /Version\/([\d.]+).*Safari/.exec(userAgent)[1]) ||
    'Unknown browser';
  return { device, browser, appleTouch: ipadAsMac || !!ios };
}

/**
 * The text Copy results puts on the clipboard: when, which build, which device and browser,
 * the picture and animation tested, how the person drew, then the timing readout.
 */
export function formatReport({ now, app, env, picture, input }, summary, { everyFrame }) {
  const { device, browser, appleTouch } = describeDevice(env);
  const lines = [
    'PETSCII Graphics Lab · monitor test · ' + now,
    'App ' + app.version + ' · build ' + app.build,
    'Device ' + device + ' · ' + env.maxTouchPoints + ' touch points · ' + (env.hardwareConcurrency || '?') + ' cores' + (env.deviceMemory ? ' · ' + env.deviceMemory + ' GB memory' : ''),
    'Browser ' + browser + (appleTouch ? ' (Safari’s version follows the iPadOS version)' : ''),
    'Screen ' + env.screenWidth + ' × ' + env.screenHeight + ' at ' + env.devicePixelRatio + '× · window ' + env.viewportWidth + ' × ' + env.viewportHeight + ' (' + (env.viewportWidth >= env.viewportHeight ? 'landscape' : 'portrait') + ')',
    'Picture ' + picture.columns + ' × ' + picture.rows + ' · ' + picture.machine + ' · Movement ' + picture.movement + ' · Color ' + picture.color + ' · loop ' + picture.seconds + ' s',
    'Drawn with ' + (Object.entries(input).filter(([, n]) => n).map(([kind, n]) => kind + ' (' + n + ' moves)').join(', ') || 'nothing yet'),
    readoutText(summary, { everyFrame }),
    'Browser string ' + env.userAgent,
  ];
  return lines.join('\n');
}

/** What the browser reports about this device and window, read when Copy results is tapped. */
export function readEnvironment() {
  return {
    userAgent: navigator.userAgent,
    platform: navigator.userAgentData?.platform || navigator.platform || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    hardwareConcurrency: navigator.hardwareConcurrency || 0,
    deviceMemory: navigator.deviceMemory || 0,
    devicePixelRatio: window.devicePixelRatio || 1,
    screenWidth: screen.width,
    screenHeight: screen.height,
    viewportWidth: innerWidth,
    viewportHeight: innerHeight,
  };
}

const WINDOW_MS = 2000;
// Stroke lag and pauses while drawing are kept longer, so they are still there when Copy results is tapped.
const DRAWING_WINDOW_MS = 30000;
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
 * @param {{version: string, build: string}} deps.app
 * @param {() => object} deps.picture   Columns, rows, machine and the animation's names, for the report
 */
export function initMotionMonitorSpike({ stage, canvas, source, cells, count, delay, draw, app, picture }) {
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
    '<button type="button" id="motionMonitorHide" aria-label="Hide the monitor" aria-expanded="true">✕</button>' +
    '</div>';
  stage.append(box);
  // The monitor can be put away; a small Monitor key brings it back. Hidden, it keeps measuring.
  const showKey = document.createElement('button');
  showKey.type = 'button';
  showKey.id = 'motionMonitorShow';
  showKey.className = 'motion-monitor-show';
  showKey.textContent = 'Monitor';
  showKey.hidden = true;
  stage.append(showKey);
  function setHidden(hidden) {
    box.hidden = hidden;
    showKey.hidden = !hidden;
    (hidden ? showKey : box.querySelector('#motionMonitorHide')).focus({ preventScroll: true });
  }
  box.querySelector('#motionMonitorHide').onclick = () => setHidden(true);
  showKey.onclick = () => setHidden(false);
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
  let samples = { frames: [], draws: [], inputs: [], drawingGaps: [] };
  let drawing = false;
  // True from a stroke's first event until the frame after it ends, so a frame gap that spans a stroke counts.
  let strokeInFrame = false;
  let lastFrameTime = 0;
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
  // Which kind of pointer drew (finger, Pencil, mouse), for the report.
  const input = { touch: 0, pen: 0, mouse: 0 };
  canvas.addEventListener('pointerdown', () => { drawing = true; strokeInFrame = true; });
  addEventListener('pointerup', () => { drawing = false; }, true);
  addEventListener('pointercancel', () => { drawing = false; }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!e.buttons && e.pointerType !== 'touch') return;
    pendingInputs.push(e.timeStamp);
    if (e.pointerType in input) input[e.pointerType]++;
  }, { passive: true });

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
    const now = new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    const text = formatReport({ now, app, env: readEnvironment(), picture: picture(), input: { finger: input.touch, Pencil: input.pen, mouse: input.mouse } }, summary, { everyFrame });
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
    if (strokeInFrame && lastFrameTime) samples.drawingGaps.push({ t: now, ms: now - lastFrameTime });
    strokeInFrame = drawing;
    lastFrameTime = now;
    // performance.now(), not the frame's start time: Safari can stamp a move later than the frame start.
    const handled = performance.now();
    for (const t of pendingInputs) samples.inputs.push({ t: now, ms: Math.max(0, handled - t) });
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
      inputs: trimSamples(samples.inputs, now, DRAWING_WINDOW_MS),
      drawingGaps: trimSamples(samples.drawingGaps, now, DRAWING_WINDOW_MS),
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
