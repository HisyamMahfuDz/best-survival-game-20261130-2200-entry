// Emberhold — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The
// game moves between title, play, paused, game over and victory screens, with
// dawn-choice and crafting overlays inside play.
//
// ?seed=N fixes the clearing. ?shot=start|play|craft|dawn|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady (plus window.__shotDensity) for a screenshot.
import { BEST_KEY, RECIPES, STEP, TOTAL_DAYS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAWN, EVENT_HIT, EVENT_NIGHT, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_BUILD_FIRE, ACTION_CONFIRM, ACTION_CRAFT, ACTION_EAT, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { assertPlayDensity, stageShot } from './shots.js';
import { SoundFX } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = new SoundFX();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best run then lasts this visit only.
  }
}

// The dawn cards are laid out in render.js drawDawn; these rects match it.
function dawnCardAt(mx, my) {
  const cw = 300;
  const ch = 240;
  const gap = 26;
  const total = cw * 3 + gap * 2;
  const x0 = (1280 - total) / 2;
  for (let i = 0; i < 3; i += 1) {
    const x = x0 + i * (cw + gap);
    if (mx >= x && mx <= x + cw && my >= 220 && my <= 220 + ch) return i;
  }
  return -1;
}

// Craft rows are laid out in render.js drawCraft; these rects match it.
function craftRowAt(mx, my) {
  const pw = 640;
  const px = (1280 - pw) / 2;
  const py = 110;
  for (let i = 0; i < RECIPES.length; i += 1) {
    const y = py + 100 + i * 62;
    if (mx >= px + 24 && mx <= px + pw - 24 && my >= y && my <= y + 52) return i;
  }
  return -1;
}

// Hotbar slots are laid out in render.js drawHud; these rects match it.
function hotbarAt(mx, my) {
  const bw = 150;
  const bx = (1280 - bw * 4 - 30) / 2;
  const y = 720 - 66;
  for (let i = 0; i < 4; i += 1) {
    const x = bx + i * (bw + 10);
    if (mx >= x && mx <= x + bw && my >= y && my <= y + 54) return i;
  }
  return -1;
}

function runShot(name) {
  const scene = stageShot(name, world, renderer);
  window.__shotDensity = scene.density;
  window.__shotProblems = name === 'play' ? assertPlayDensity(scene.density) : [];
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.ensure();
    announce(`Playing. Survive ${TOTAL_DAYS} days.`);
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const survived = won ? TOTAL_DAYS : world.state.day - 1;
    if (survived > best) {
      best = survived;
      saveBest(best);
    }
    if (won) sound.win();
    else sound.lose();
    announce(won ? `You survived all ${TOTAL_DAYS} days.` : `Game over on day ${world.state.day}.`);
  }

  function mouseWorld() {
    const m = input.mouse();
    const cam = renderer.camera();
    return { x: m.x + cam.x, y: m.y + cam.y, clicked: m.clicked };
  }

  function handleDawnKeys() {
    const n = input.numberPressed();
    if (n >= 1 && n <= 3) {
      const line = world.chooseDawn(n - 1);
      if (line) { sound.dawn(); announce(line); }
      return true;
    }
    const m = input.mouse();
    if (input.takeClick()) {
      const idx = dawnCardAt(m.x, m.y);
      if (idx >= 0) {
        const line = world.chooseDawn(idx);
        if (line) { sound.dawn(); announce(line); }
        return true;
      }
    }
    return false;
  }

  function handleCraftKeys() {
    const n = input.numberPressed();
    if (n >= 1 && n <= RECIPES.length) {
      const ev = world.craftFromMenu(RECIPES[n - 1].id);
      if (ev) sound.craft();
      return true;
    }
    const m = input.mouse();
    if (input.takeClick()) {
      const idx = craftRowAt(m.x, m.y);
      if (idx >= 0) {
        const ev = world.craftFromMenu(RECIPES[idx].id);
        if (ev) sound.craft();
        return true;
      }
    }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    const state = world.state;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if ((actions & ACTION_CONFIRM) || input.takeClick()) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if ((actions & ACTION_PAUSE) || (actions & ACTION_CONFIRM) || input.takeClick()) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // SCREEN_PLAY
    if (state.mode === 'dawn') {
      handleDawnKeys();
      return;
    }
    if (state.mode === 'craft') {
      if ((actions & ACTION_CRAFT) || (actions & ACTION_PAUSE)) {
        world.closeCraft();
        announce('Playing.');
        return;
      }
      handleCraftKeys();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_CRAFT) {
      state.mode = 'craft';
      state.craftOpen = true;
      announce('Crafting menu. Press 1-5 or click a recipe.');
      return;
    }
    if (actions & ACTION_BUILD_FIRE) {
      const ev = world.buildFire();
      if (ev) sound.craft();
      return;
    }
    if (actions & ACTION_EAT) world.eat();
    // Hotbar: number keys pick a slot, clicking a slot crafts it at once.
    const n = input.numberPressed();
    if (n >= 1 && n <= 4) state.hotbar = n - 1;
    const m = input.mouse();
    if (input.takeClick()) {
      const slot = hotbarAt(m.x, m.y);
      if (slot >= 0) {
        const ev = world.craftFromMenu(['campfire', 'axe', 'shelter', 'bandage'][slot]);
        if (ev) sound.craft();
      }
    }
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, false, { x: state.player.x, y: state.player.y }, 0);
      return;
    }
    const move = input.move();
    const mw = mouseWorld();
    const events = world.step(
      STEP, move,
      input.useHeld() || mw.clicked,
      { x: mw.x, y: mw.y },
      0, // C / B / Q are handled in handleActions, not here
    );
    input.takeClick();
    if (events & EVENT_HIT) {
      sound.hurt();
      announce(state.player.health <= 20 ? 'Hurt badly — find food or fire.' : 'A wolf bit you.');
    }
    if (events & EVENT_NIGHT) sound.howl();
    if (events & EVENT_DAWN) sound.dawn();
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR' && (screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    if (event.code === 'KeyM') {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberhold. Press Space or click to start.');
  // Debug hook for play-testing: the live world, and the current screen.
  window.__emberhold = world;
  window.__emberholdScreen = () => screen;
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
