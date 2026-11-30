// Emberhold — keyboard + mouse input. WASD/arrows walk, mouse click chops,
// mines, gathers or swings the axe at whatever is under the cursor, Space
// swings too, C opens crafting, B builds a campfire, 1-4 pick a hotbar slot,
// Q eats, P pauses, M mutes, Enter/click confirms on menus.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CRAFT = 4;
export const ACTION_BUILD_FIRE = 8;
export const ACTION_EAT = 16;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, down: false, clicked: false };
  let wheel = 0;

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(codeOf(event));
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyC') actions |= ACTION_CRAFT;
    if (event.code === 'KeyB') actions |= ACTION_BUILD_FIRE;
    if (event.code === 'KeyQ') actions |= ACTION_EAT;
  });
  window.addEventListener('keyup', (event) => keys.delete(codeOf(event)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    mouse.down = true;
    mouse.clicked = true;
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheel += event.deltaY > 0 ? 1 : -1;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    // -1, 0 or 1 on each axis, from WASD or the arrow keys.
    move() {
      const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      return { x, y };
    },
    // True while the mouse button (or Space) is held: hold to keep swinging.
    useHeld() {
      return mouse.down || keys.has('Space');
    },
    mouse() {
      return { x: mouse.x, y: mouse.y, clicked: mouse.clicked };
    },
    takeClick() {
      const was = mouse.clicked;
      mouse.clicked = false;
      return was;
    },
    wheelDelta() {
      const d = wheel;
      wheel = 0;
      return d;
    },
    numberPressed() {
      for (let n = 1; n <= 4; n += 1) {
        if (keys.has(`Digit${n}`)) return n;
      }
      return 0;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    anyKey() {
      return keys.size > 0;
    },
  };
}
