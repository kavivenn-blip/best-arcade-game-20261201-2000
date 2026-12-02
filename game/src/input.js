// Keyboard and pointer input. Held keys steer the orbit (left/right around the ring,
// up/down in/out); one-shot presses (Kilau flash, start, restart, pause, mute) are queued
// as bit flags and taken once by the loop, so a press between two frames is never lost
// and never counted twice. A click on the canvas fires Kilau while playing, and confirms
// on the title and game-over screens.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_KILAU = 4;
export const ACTION_RESTART = 8;
export const ACTION_MUTE = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const IN = new Set(['ArrowUp', 'KeyW']);
const OUT = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const KILAU = new Set(['Space']);
const RESTART = new Set(['KeyR']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let left = false;
  let right = false;
  let inward = false;
  let outward = false;
  let actions = 0;
  let pointer = { x: 0, y: 0, down: false };

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (IN.has(event.code)) inward = true;
    else if (OUT.has(event.code)) outward = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (KILAU.has(event.code)) {
      if (!event.repeat) actions |= ACTION_KILAU;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (IN.has(event.code)) inward = false;
    else if (OUT.has(event.code)) outward = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    inward = false;
    outward = false;
  });
  target.addEventListener('pointerdown', (event) => {
    pointer = { x: event.clientX, y: event.clientY, down: true };
    actions |= ACTION_KILAU | ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  return {
    /** -1 for counter-clockwise, 1 for clockwise, 0 for neither or both. */
    steer() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** -1 for inward, 1 for outward, 0 for neither or both. */
    radial() {
      return (outward ? 1 : 0) - (inward ? 1 : 0);
    },
    /** The last pointer position in client pixels, and whether it is held down. */
    pointer() {
      return pointer;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
