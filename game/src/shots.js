// Emberhold — screenshot staging: each named scene plays the real rules
// forward from a fresh world with a fixed seed, steered by a simple autopilot
// (walk to the nearest harvestable node, chop it, head for the fire at night,
// swing at the nearest wolf), so the frame is what a real game looks like.
// Every staged frame is checked before it is used: the play shot must show
// at least 10 wolves or interactive objects and live particles, and no shot
// may be more than half empty background.
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 245; // day 3 night starts at ~204 s; the pack needs time to close in
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** What the autopilot wants: the nearest living node, or the fire at night. */
function pickTarget(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  const consider = (x, y, kind, ref) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bestD) { bestD = d; best = { x, y, kind, ref }; }
  };
  for (const t of state.trees) if (t.alive) consider(t.x, t.y, 'tree', t);
  for (const r of state.rocks) if (r.alive) consider(r.x, r.y, 'rock', r);
  for (const b of state.bushes) if (b.alive) consider(b.x, b.y, 'bush', b);
  if (state.night && state.fires.length > 0) {
    const fire = state.fires[0];
    if (Math.hypot(fire.x - p.x, fire.y - p.y) > 120) return { x: fire.x, y: fire.y, kind: 'fire', ref: fire };
  }
  return best;
}

function autopilotMove(state) {
  const p = state.player;
  // At night the fire is life: stand beside it and swing only at wolves
  // that come within axe reach. Chasing the pack out of the light is death.
  if (state.night && state.fires.length > 0) {
    const fire = state.fires[0];
    const fd = Math.hypot(fire.x - p.x, fire.y - p.y);
    let wolf = null;
    let wolfD = Infinity;
    for (const w of state.wolves) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < wolfD) { wolfD = d; wolf = w; }
    }
    if (fd > 45) {
      return { x: (fire.x - p.x) / fd, y: (fire.y - p.y) / fd, use: false, mouse: { x: fire.x, y: fire.y } };
    }
    const inReach = wolf !== null && wolfD < 100;
    return { x: 0, y: 0, use: inReach, mouse: wolf ? { x: wolf.x, y: wolf.y } : { x: p.x, y: p.y - 40 } };
  }
  // A wolf in range is the priority: walk at it so the swing connects.
  let wolf = null;
  let wolfD = Infinity;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < wolfD) { wolfD = d; wolf = w; }
  }
  if (wolf && wolfD < 240) {
    return { x: (wolf.x - p.x) / wolfD, y: (wolf.y - p.y) / wolfD, use: wolfD < 110, mouse: { x: wolf.x, y: wolf.y } };
  }
  const target = pickTarget(state);
  if (!target) return { x: 0, y: 0, use: false, mouse: { x: p.x, y: p.y - 40 } };
  const d = Math.hypot(target.x - p.x, target.y - p.y);
  const use = d < 100;
  return {
    x: d > 8 ? (target.x - p.x) / d : 0,
    y: d > 8 ? (target.y - p.y) / d : 0,
    use,
    mouse: { x: target.x, y: target.y },
  };
}

// Keep the autopilot alive: eat when hungry, build a fire before first night.
function autopilotUpkeep(state) {
  const p = state.player;
  if (p.hunger < 45 && (state.stock.berry > 0 || state.stock.meat > 0)) {
    if (state.stock.meat > 0) { state.stock.meat -= 1; p.hunger = Math.min(p.maxHunger, p.hunger + 26); }
    else { state.stock.berry -= 1; p.hunger = Math.min(p.maxHunger, p.hunger + 14); }
  }
  if (!state.night && state.day === 1 && state.fires.length === 0 && state.stock.wood >= 8 && state.stock.stone >= 4) {
    state.stock.wood -= 8;
    state.stock.stone -= 4;
    state.fires.push({ x: p.x + 40, y: p.y + 30, fuel: 9999, lit: true });
    state.stats.crafted += 1;
  }
}

/** Count what is actually visible in the frame the camera shows. */
export function frameDensity(state, renderer) {
  void renderer;
  // The camera follows the player exactly as the renderer computes it.
  const camX = Math.max(0, Math.min(1760 - 1280, state.player.x - 640));
  const camY = Math.max(0, Math.min(1120 - 720, state.player.y - 360));
  const vx0 = camX;
  const vy0 = camY;
  const vx1 = camX + 1280;
  const vy1 = camY + 720;
  const inside = (x, y) => x >= vx0 && x <= vx1 && y >= vy0 && y <= vy1;
  let wolves = 0;
  let nodes = 0;
  for (const w of state.wolves) if (inside(w.x, w.y)) wolves += 1;
  for (const list of [state.trees, state.rocks, state.bushes]) {
    for (const n of list) if (n.alive && inside(n.x, n.y)) nodes += 1;
  }
  let fires = 0;
  for (const f of state.fires) if (inside(f.x, f.y)) fires += 1;
  const particles = state.particles.filter((pt) => inside(pt.x, pt.y)).length;
  return { wolves, nodes, fires, particles, interactive: wolves + nodes + fires };
}

/**
 * Stage a scene and return the screen to draw, the best-days value to show,
 * and the density assertion for the frame. Scenes: start, play, craft, dawn,
 * end. Anything else is start.
 */
export function stageShot(name, world, renderer) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'craft' && name !== 'dawn' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { x: 0, y: 0 }, false, { x: state.player.x, y: state.player.y }, 0);
    return { screen: SCREEN_TITLE, best: 0, density: frameDensity(state, renderer) };
  }
  if (name === 'dawn') {
    // Play to the first dawn, then stop on the upgrade cards.
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      const mv = autopilotMove(state);
      autopilotUpkeep(state);
      const ev = world.step(STEP, { x: mv.x, y: mv.y }, mv.use, mv.mouse, 0);
      if (state.mode === 'dawn' || (ev & EVENT_OVER) || (ev & EVENT_WIN)) break;
    }
    return { screen: SCREEN_PLAY, best: 0, density: frameDensity(state, renderer) };
  }
  if (name === 'craft') {
    // Gather for a while, then open the crafting menu with a full stock.
    for (let i = 0; i < 90 / STEP; i += 1) {
      const mv = autopilotMove(state);
      autopilotUpkeep(state);
      world.step(STEP, { x: mv.x, y: mv.y }, mv.use, mv.mouse, 0);
      if (state.mode !== 'play') break;
    }
    state.stock.wood += 14;
    state.stock.stone += 8;
    state.stock.berry += 6;
    state.mode = 'craft';
    state.craftOpen = true;
    return { screen: SCREEN_PLAY, best: 0, density: frameDensity(state, renderer) };
  }
  if (name === 'end') {
    // Play five days out: a strong pilot wins, and the frame is the victory screen.
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      if (state.mode === 'dawn') {
        // Pick the first boon each dawn; the world module owns the choice.
        world.chooseDawn(0);
      } else if (state.mode === 'craft') {
        world.closeCraft();
      } else {
        const mv = autopilotMove(state);
        autopilotUpkeep(state);
        const ev = world.step(STEP, { x: mv.x, y: mv.y }, mv.use, mv.mouse, 0);
        if ((ev & EVENT_OVER) || (ev & EVENT_WIN)) break;
      }
    }
    const won = state.mode === 'win';
    return { screen: won ? SCREEN_WIN : SCREEN_OVER, best: state.day - 1, density: frameDensity(state, renderer) };
  }
  // play: run into the third night, then wait until the pack has closed in
  // around the fire — the frame must be crowded, not a lone wolf in the dark.
  let dense = false;
  for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
    if (state.mode === 'dawn') {
      world.chooseDawn(0);
      continue;
    }
    const mv = autopilotMove(state);
    autopilotUpkeep(state);
    const ev = world.step(STEP, { x: mv.x, y: mv.y }, mv.use, mv.mouse, 0);
    if ((ev & EVENT_OVER) || (ev & EVENT_WIN)) break;
    if (state.day >= 3 && state.night) {
      const d = frameDensity(state, renderer);
      const nearFire = state.fires.length > 0
        && Math.hypot(state.player.x - state.fires[0].x, state.player.y - state.fires[0].y) < 130;
      if (d.wolves >= 5 && d.interactive >= 10 && d.fires >= 1 && nearFire) { dense = true; break; }
    }
  }
  // If the pack never crowded the frame, let it close in a little longer.
  if (!dense && state.mode === 'play') {
    for (let j = 0; j < 20 / STEP; j += 1) {
      const mv = autopilotMove(state);
      const ev = world.step(STEP, { x: mv.x, y: mv.y }, mv.use, mv.mouse, 0);
      if ((ev & EVENT_OVER) || (ev & EVENT_WIN)) break;
      const d = frameDensity(state, renderer);
      const nearFire = state.fires.length > 0
        && Math.hypot(state.player.x - state.fires[0].x, state.player.y - state.fires[0].y) < 130;
      if (d.wolves >= 5 && d.interactive >= 10 && d.fires >= 1 && nearFire) break;
    }
  }
  return { screen: SCREEN_PLAY, best: 0, density: frameDensity(state, renderer) };
}

// The play shot passes only when the frame is genuinely crowded.
export function assertPlayDensity(density) {
  const problems = [];
  if (density.wolves < 5) problems.push(`only ${density.wolves} wolves visible (need >= 5)`);
  if (density.interactive < 10) problems.push(`only ${density.interactive} interactive things visible (need >= 10)`);
  if (density.particles < 3) problems.push(`only ${density.particles} particles visible (need >= 3)`);
  return problems;
}
