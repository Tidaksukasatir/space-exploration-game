// Keyboard and mouse input. Held keys give a thrust vector; one-shot presses (start,
// restart, pause, scan) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. A mouse click on the map
// sets a navigation waypoint the ship flies itself toward; any thrust key cancels it.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_RESTART = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['KeyE']);
const RESTART = new Set(['KeyR']);
const NULLDRIVE = new Set(['KeyQ']);

export function createInput(canvas, toWorld) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let nullDrive = false;
  let actions = 0;
  let waypoint = null;

  function press(event, codes, flag) {
    if (!codes.has(event.code)) return false;
    if (!event.repeat) actions |= flag;
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (NULLDRIVE.has(event.code)) nullDrive = true;
    else if (press(event, CONFIRM, ACTION_CONFIRM)) { /* queued */ }
    else if (press(event, PAUSE, ACTION_PAUSE)) { /* queued */ }
    else if (press(event, SCAN, ACTION_SCAN)) { /* queued */ }
    else if (press(event, RESTART, ACTION_RESTART)) { /* queued */ }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (NULLDRIVE.has(event.code)) nullDrive = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    left = false; right = false; up = false; down = false; nullDrive = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = toWorld(event.clientX, event.clientY);
    if (point) waypoint = point;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Thrust vector from held keys, -1..1 on each axis (0 when the waypoint flies). */
    thrust() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      if (x !== 0 || y !== 0) waypoint = null;
      return { x, y };
    },
    /** Whether the Null Drive key (Q) is held down. */
    nullDrive() {
      return nullDrive;
    },
    /** The waypoint the mouse set, or null. Cleared when the ship arrives or keys steer. */
    getWaypoint() {
      return waypoint;
    },
    clearWaypoint() {
      waypoint = null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
