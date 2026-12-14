/**
 * Touch gestures on the canvas (redesign Phase 7).
 *
 * | Gesture                                   | Result         |
 * | ----------------------------------------- | -------------- |
 * | One finger held still for HOLD_MS          | `onPick`       |
 * | Two fingers tapped together               | `onUndo`       |
 * | Three fingers tapped together             | `onRedo`       |
 *
 * Pinch and two-finger pan stay in `editor/canvas-view.js`; they are never classified as taps
 * because a finger that moves TAP_SLOP_PX or more spoils the tap.
 *
 * `classifyGesture` is pure so the timing rules can be unit tested without a browser.
 * `initTouchGestures` records one gesture at a time (from the first finger down until every
 * finger is up) and asks the classifier what it was.
 */

export const HOLD_MS = 450;
export const HOLD_SLOP_PX = 6;
/** Every finger of a tap lands within this time of the first finger. */
export const TAP_MS = 250;
/** …and every finger lifts within this time of the last finger landing. */
export const TAP_LIFT_MS = 250;
export const TAP_SLOP_PX = 10;

const TAP_RESULT = Object.freeze({ 2: 'two-finger-tap', 3: 'three-finger-tap' });

/**
 * Classify one gesture.
 *
 * @param {Array<{type:'down'|'move'|'up'|'cancel', id:number, x:number, y:number, t:number}>} events
 *   in time order, starting with the first finger down.
 * @param {number} [now] time of the check; defaults to the last event's time. A hold is still
 *   recognized while its finger is down, so the caller passes the timer's time here.
 * @returns {'hold-pick'|'two-finger-tap'|'three-finger-tap'|null}
 */
export function classifyGesture(events, now) {
  if (!Array.isArray(events) || !events.length || events[0].type !== 'down') return null;
  const fingers = new Map();
  for (const e of events) {
    if (e.type === 'cancel') return null;
    if (e.type === 'down') {
      if (fingers.has(e.id)) return null;
      fingers.set(e.id, { x: e.x, y: e.y, down: e.t, up: null, travel: 0 });
      continue;
    }
    const f = fingers.get(e.id);
    if (!f) continue;
    f.travel = Math.max(f.travel, Math.hypot(e.x - f.x, e.y - f.y));
    if (e.type === 'up') f.up = e.t;
  }
  const list = [...fingers.values()];
  const end = now ?? events[events.length - 1].t;

  if (list.length === 1) {
    const [f] = list;
    const heldUntil = f.up ?? end;
    return f.travel < HOLD_SLOP_PX && heldUntil - f.down >= HOLD_MS ? 'hold-pick' : null;
  }

  const result = TAP_RESULT[list.length];
  if (!result) return null;
  if (list.some(f => f.up === null || f.travel >= TAP_SLOP_PX)) return null;
  const firstDown = Math.min(...list.map(f => f.down));
  const lastDown = Math.max(...list.map(f => f.down));
  const lastUp = Math.max(...list.map(f => f.up));
  if (lastDown - firstDown > TAP_MS) return null;
  if (lastUp - lastDown > TAP_LIFT_MS) return null;
  return result;
}

/**
 * Listen for touch gestures on `frame` (the canvas's scroll box), capturing before the drawing
 * listeners on `canvas`.
 *
 * Nothing is cancelled while a gesture is undecided: a resting second finger never stops a
 * stroke. Only a confirmed tap calls `cancelStroke` (to revert what its first finger began)
 * before `onUndo` or `onRedo`.
 *
 * @param {object} options
 * @param {HTMLElement} options.frame
 * @param {HTMLCanvasElement} options.canvas
 * @param {(point:{clientX:number, clientY:number}) => void} options.onPick
 * @param {() => void} options.onUndo
 * @param {() => void} options.onRedo
 * @param {() => void} options.cancelStroke
 * @param {() => boolean} [options.isEnabled] false while gestures must do nothing (read-only preview).
 * @param {() => boolean} [options.canHoldPick] false when the current tool does not take a hold.
 * @param {(fn:() => void, ms:number) => any} [options.setTimer]
 * @param {(handle:any) => void} [options.clearTimer]
 * @returns {{multiTouch: () => boolean}} `multiTouch` is true from the second finger of a gesture
 *   until the next gesture starts, so a lifted first finger knows not to paint its tap.
 */
export function initTouchGestures(options) {
  const {
    frame,
    canvas,
    onPick,
    onUndo,
    onRedo,
    cancelStroke,
    isEnabled = () => true,
    canHoldPick = () => true,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = handle => clearTimeout(handle),
  } = options;

  let events = [];
  const down = new Set();
  let fingersSeen = 0;
  let holdTimer = null;
  let holdFired = false;

  function stopHoldTimer() {
    if (holdTimer !== null) clearTimer(holdTimer);
    holdTimer = null;
  }

  function record(type, e) {
    events.push({ type, id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp });
  }

  function movedAtLeast(slop) {
    const start = new Map();
    for (const e of events) {
      if (e.type === 'down') start.set(e.id, e);
      else {
        const s = start.get(e.id);
        if (s && Math.hypot(e.x - s.x, e.y - s.y) >= slop) return true;
      }
    }
    return false;
  }

  function onDown(e) {
    if (e.pointerType !== 'touch') return;
    // A primary touch always starts a new gesture, so a lost pointerup cannot wedge the next one.
    if (!down.size || e.isPrimary) {
      stopHoldTimer();
      events = [];
      down.clear();
      fingersSeen = 0;
      holdFired = false;
    }
    down.add(e.pointerId);
    fingersSeen += 1;
    record('down', e);
    if (fingersSeen > 1) {
      stopHoldTimer();
      return;
    }
    if (!isEnabled() || !canHoldPick() || e.target !== canvas) return;
    const point = { clientX: e.clientX, clientY: e.clientY };
    const startedAt = e.timeStamp;
    holdTimer = setTimer(() => {
      holdTimer = null;
      if (classifyGesture(events, startedAt + HOLD_MS) !== 'hold-pick') return;
      holdFired = true;
      onPick(point);
    }, HOLD_MS);
  }

  function onMove(e) {
    if (!down.has(e.pointerId)) return;
    record('move', e);
    if (holdTimer !== null && movedAtLeast(HOLD_SLOP_PX)) stopHoldTimer();
  }

  function onEnd(e) {
    if (!down.has(e.pointerId)) return;
    record(e.type === 'pointercancel' ? 'cancel' : 'up', e);
    down.delete(e.pointerId);
    stopHoldTimer();
    if (down.size) return;
    const kind = holdFired || !isEnabled() ? null : classifyGesture(events);
    events = [];
    if (kind !== 'two-finger-tap' && kind !== 'three-finger-tap') return;
    // Runs before the canvas sees this pointerup, so the last finger cannot finish a stroke.
    cancelStroke();
    // Undo after the event, once every drawing listener has finished with it.
    queueMicrotask(kind === 'two-finger-tap' ? onUndo : onRedo);
  }

  frame.addEventListener('pointerdown', onDown, true);
  frame.addEventListener('pointermove', onMove, true);
  for (const type of ['pointerup', 'pointercancel']) frame.addEventListener(type, onEnd, true);

  return { multiTouch: () => fingersSeen > 1 };
}
