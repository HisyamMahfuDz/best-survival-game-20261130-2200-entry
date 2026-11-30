// Emberhold — the world: one pine clearing, five days, and the wolves that
// own the night. The state is plain data; step() advances it one fixed step
// and returns an event bitmask. Nothing here draws or listens to keys.
import {
  DAY_LENGTH, DAY_SECONDS, FOOD, HARVEST, PLAYER, SPAWN, TOTAL_DAYS, WOLF,
  WORLD_H, WORLD_W, alphaForNight, wolvesForNight,
} from './config.js';
import { applyUpgrade, canAfford, drawDawnChoices, emptyStock, payCost, recipeById } from './crafting.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_DAWN = 8;
export const EVENT_NIGHT = 16;
export const EVENT_CRAFT = 32;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makeNode(random, kind, x, y) {
  const base = { kind, x, y, phase: random.next() * TAU, sway: 0.6 + random.next() * 0.8 };
  if (kind === 'tree') return { ...base, radius: 20, hits: HARVEST.treeHits, maxHits: HARVEST.treeHits, alive: true };
  if (kind === 'rock') return { ...base, radius: 22, hits: HARVEST.rockHits, maxHits: HARVEST.rockHits, alive: true };
  return { ...base, radius: 18, hits: HARVEST.bushHits, maxHits: HARVEST.bushHits, alive: true, regrow: 0 };
}

export function createWorld(random) {
  const state = {
    random,
    player: null,
    stock: emptyStock(),
    trees: [],
    rocks: [],
    bushes: [],
    grass: [],
    flowers: [],
    stumps: [],
    wolves: [],
    fires: [],
    shelter: null,
    particles: [],
    floaters: [],
    log: [],
    day: 1,
    clock: 0,
    night: false,
    mode: 'play', // play | dawn | craft | over | win
    dawnChoices: [],
    craftOpen: false,
    hotbar: 0, // 0 campfire, 1 axe, 2 shelter, 3 bandage
    rain: 0,
    nextRain: 25,
    stats: { kills: 0, harvested: 0, crafted: 0, wolvesSeen: 0 },
    time: 0,
    announcedNight: false,
    announcedDawn: true,
  };
  resetWorld(state);
  return {
    state,
    reset() { resetWorld(state); },
    step(dt, move, use, mouseWorld, actions) { return stepWorld(state, dt, move, use, mouseWorld, actions); },
    chooseDawn(index) { return chooseDawnUpgrade(state, index); },
    craftFromMenu(id) { return craftFromMenu(state, id); },
    closeCraft() { closeCraft(state); },
    buildFire() { return buildCampfire(state); },
    eat() { return eatFood(state); },
  };
}

function scatter(random, count, margin) {
  const points = [];
  let guard = 0;
  while (points.length < count && guard < count * 40) {
    guard += 1;
    const x = random.range(margin, WORLD_W - margin);
    const y = random.range(margin, WORLD_H - margin);
    if (dist(x, y, WORLD_W / 2, WORLD_H / 2) < 150) continue;
    if (points.every((p) => dist(p.x, p.y, x, y) > 74)) points.push({ x, y });
  }
  return points;
}

export function resetWorld(state) {
  const { random } = state;
  state.player = {
    x: WORLD_W / 2, y: WORLD_H / 2, radius: PLAYER.radius,
    health: PLAYER.maxHealth, maxHealth: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger, maxHunger: PLAYER.maxHunger,
    speedMul: 1, damageBonus: 0, yieldBonus: 0, armor: 0,
    faceX: 0, faceY: -1, swing: 0, swingT: 0, cooldown: 0, eatT: 0,
    hurtT: 0, hasAxe: false, hasTorch: false,
  };
  state.stock = emptyStock();
  state.trees = scatter(random, SPAWN.trees, 70).map((p) => makeNode(random, 'tree', p.x, p.y));
  state.rocks = scatter(random, SPAWN.rocks, 70).map((p) => makeNode(random, 'rock', p.x, p.y));
  state.bushes = scatter(random, SPAWN.bushes, 70).map((p) => makeNode(random, 'bush', p.x, p.y));
  state.grass = scatter(random, SPAWN.grassTufts, 30).map((p) => ({ ...p, kind: 'grass', phase: random.next() * TAU }));
  state.flowers = scatter(random, SPAWN.flowers, 30).map((p) => ({ ...p, kind: 'flower', hue: random.pick(['#e86a8a', '#f2d06b', '#c9a7f5']) }));
  state.stumps = scatter(random, SPAWN.stumps, 60).map((p) => ({ ...p, kind: 'stump' }));
  state.wolves = [];
  state.fires = [];
  state.shelter = null;
  state.particles = [];
  state.floaters = [];
  state.log = [];
  state.day = 1;
  state.clock = 0;
  state.night = false;
  state.mode = 'play';
  state.dawnChoices = [];
  state.craftOpen = false;
  state.hotbar = 0;
  state.rain = 0;
  state.nextRain = 25 + random.next() * 20;
  state.stats = { kills: 0, harvested: 0, crafted: 0, wolvesSeen: 0 };
  state.time = 0;
  state.announcedNight = false;
  state.announcedDawn = true;
  state.fireRadiusBonus = 0;
  state.wolfFearBonus = 0;
  pushLog(state, 'Day 1 — gather wood and stone before dark.');
  pushLog(state, 'Wolves hunt at night. Build a campfire (B).');
}

export function isNight(state) {
  return state.clock >= DAY_LENGTH;
}

// 1 at noon, 0 at midnight: the renderer tints the world with this.
export function daylight(state) {
  if (!isNight(state)) {
    const t = state.clock / DAY_LENGTH;
    return 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t));
  }
  const t = (state.clock - DAY_LENGTH) / (DAY_SECONDS - DAY_LENGTH);
  return 0.24 + 0.12 * Math.sin(Math.PI * Math.min(1, t));
}

function pushLog(state, text) {
  state.log.push({ text, t: state.time });
  if (state.log.length > 3) state.log.shift();
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color ?? '#fff', life: 1.1, max: 1.1 });
}

function burst(state, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = state.random.next() * TAU;
    const v = (speed ?? 90) * (0.4 + state.random.next() * 0.8);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.5 + state.random.next() * 0.4, max: 0.9, color, size: 2 + state.random.next() * 3,
    });
  }
}

function nearestNode(state, x, y, range) {
  let best = null;
  let bestD = range;
  for (const list of [state.trees, state.rocks, state.bushes]) {
    for (const node of list) {
      if (!node.alive) continue;
      const d = dist(x, y, node.x, node.y) - node.radius;
      if (d < bestD) { bestD = d; best = node; }
    }
  }
  return best;
}

function nearestWolf(state, x, y, range) {
  let best = null;
  let bestD = range;
  for (const wolf of state.wolves) {
    const d = dist(x, y, wolf.x, wolf.y) - wolf.radius;
    if (d < bestD) { bestD = d; best = wolf; }
  }
  return best;
}

function harvestNode(state, node) {
  const p = state.player;
  const bonus = p.yieldBonus;
  if (node.kind === 'tree') {
    const got = HARVEST.treeWood + bonus;
    state.stock.wood += got;
    addFloater(state, node.x, node.y - 26, `+${got} wood`, '#e8b34b');
    burst(state, node.x, node.y, '#8a5a2b', 10, 70);
    state.stumps.push({ x: node.x, y: node.y, kind: 'stump' });
  } else if (node.kind === 'rock') {
    const got = HARVEST.rockStone + bonus;
    state.stock.stone += got;
    addFloater(state, node.x, node.y - 26, `+${got} stone`, '#c9ced6');
    burst(state, node.x, node.y, '#9aa1ad', 10, 70);
  } else {
    const got = HARVEST.bushBerries + bonus;
    state.stock.berry += got;
    addFloater(state, node.x, node.y - 22, `+${got} berries`, '#e86a8a');
    burst(state, node.x, node.y, '#e86a8a', 8, 60);
    node.regrow = 22;
  }
  node.alive = false;
  state.stats.harvested += 1;
}

function swingAt(state, mouseWorld) {
  const p = state.player;
  const chopTime = p.hasAxe ? PLAYER.chopSeconds / 2 : PLAYER.chopSeconds;
  const atkTime = p.hasAxe ? PLAYER.attackSeconds / 2 : PLAYER.attackSeconds;
  if (p.cooldown > 0) return 0;
  // Aim at the cursor; fall back to facing.
  const dx = mouseWorld.x - p.x;
  const dy = mouseWorld.y - p.y;
  if (Math.hypot(dx, dy) > 4) {
    const len = Math.hypot(dx, dy);
    p.faceX = dx / len;
    p.faceY = dy / len;
  }
  const reach = Math.max(PLAYER.chopRange, PLAYER.attackRange);
  const wolf = nearestWolf(state, p.x + p.faceX * 40, p.y + p.faceY * 40, PLAYER.attackRange + 30);
  if (wolf) {
    p.cooldown = atkTime;
    p.swing = 1;
    p.swingT = 0.22;
    const dmg = PLAYER.attackDamage + p.damageBonus;
    wolf.health -= dmg;
    wolf.flash = 0.15;
    burst(state, wolf.x, wolf.y, '#ffd166', 8, 110);
    addFloater(state, wolf.x, wolf.y - 22, `-${dmg}`, '#ffd166');
    if (wolf.health <= 0) {
      state.wolves = state.wolves.filter((w) => w !== wolf);
      state.stock.meat += WOLF.meatDrop;
      state.stats.kills += 1;
      addFloater(state, wolf.x, wolf.y - 30, `+${WOLF.meatDrop} meat`, '#d98a5f');
      burst(state, wolf.x, wolf.y, '#8d99ae', 16, 130);
      return EVENT_HIT;
    }
    return EVENT_NONE;
  }
  const node = nearestNode(state, p.x + p.faceX * 46, p.y + p.faceY * 46, reach);
  if (node) {
    p.cooldown = chopTime;
    p.swing = 1;
    p.swingT = 0.22;
    node.hits -= 1;
    burst(state, node.x, node.y, node.kind === 'tree' ? '#7a4a22' : node.kind === 'rock' ? '#9aa1ad' : '#e86a8a', 6, 80);
    if (node.hits <= 0) harvestNode(state, node);
    return EVENT_NONE;
  }
  // Swung at nothing: a short whiff so the axe still feels alive.
  p.cooldown = atkTime;
  p.swing = 1;
  p.swingT = 0.18;
  return EVENT_NONE;
}

function buildCampfire(state) {
  const recipe = recipeById('campfire');
  const p = state.player;
  if (!canAfford(state.stock, recipe.cost)) {
    pushLog(state, `Need ${recipe.cost.wood} wood + ${recipe.cost.stone} stone for a campfire.`);
    return EVENT_NONE;
  }
  payCost(state.stock, recipe.cost);
  const fx = p.x + p.faceX * 44;
  const fy = p.y + p.faceY * 44;
  state.fires.push({ x: Math.max(60, Math.min(WORLD_W - 60, fx)), y: Math.max(60, Math.min(WORLD_H - 60, fy)), fuel: 9999, lit: true });
  state.stats.crafted += 1;
  pushLog(state, 'Campfire lit — its light keeps wolves back.');
  burst(state, fx, fy, '#ff9f1c', 18, 90);
  return EVENT_CRAFT;
}

function craftRecipe(state, id) {
  const recipe = recipeById(id);
  if (!recipe) return EVENT_NONE;
  const p = state.player;
  if (id === 'axe' && p.hasAxe) { pushLog(state, 'You already carry a stone axe.'); return EVENT_NONE; }
  if (id === 'shelter' && state.shelter) { pushLog(state, 'Your lean-to already stands.'); return EVENT_NONE; }
  if (id === 'torch' && p.hasTorch) { pushLog(state, 'You already carry a torch.'); return EVENT_NONE; }
  if (!canAfford(state.stock, recipe.cost)) {
    pushLog(state, `Not enough: ${recipe.label} needs ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ')}.`);
    return EVENT_NONE;
  }
  payCost(state.stock, recipe.cost);
  state.stats.crafted += 1;
  if (id === 'campfire') return buildCampfireFree(state);
  if (id === 'axe') { p.hasAxe = true; pushLog(state, 'Stone axe crafted — chop and strike twice as fast.'); }
  if (id === 'shelter') {
    state.shelter = { x: p.x + p.faceX * 70, y: p.y + p.faceY * 70 };
    pushLog(state, 'Lean-to built — you will heal at dawn.');
  }
  if (id === 'bandage') { p.health = Math.min(p.maxHealth, p.health + 30); pushLog(state, 'Moss bandage: +30 health.'); }
  if (id === 'torch') { p.hasTorch = true; pushLog(state, 'Pine torch lit — carry light with you.'); }
  return EVENT_CRAFT;
}

function buildCampfireFree(state) {
  const p = state.player;
  const fx = p.x + p.faceX * 44;
  const fy = p.y + p.faceY * 44;
  state.fires.push({ x: Math.max(60, Math.min(WORLD_W - 60, fx)), y: Math.max(60, Math.min(WORLD_H - 60, fy)), fuel: 9999, lit: true });
  pushLog(state, 'Campfire lit — its light keeps wolves back.');
  burst(state, fx, fy, '#ff9f1c', 18, 90);
  return EVENT_CRAFT;
}

function eatFood(state) {
  const p = state.player;
  if (p.eatT > 0) return EVENT_NONE;
  if (state.stock.meat > 0) {
    state.stock.meat -= 1;
    p.hunger = Math.min(p.maxHunger, p.hunger + FOOD.meatHunger);
    p.eatT = FOOD.eatSeconds;
    addFloater(state, p.x, p.y - 26, `+${FOOD.meatHunger} hunger`, '#d98a5f');
    return EVENT_NONE;
  }
  if (state.stock.berry > 0) {
    state.stock.berry -= 1;
    p.hunger = Math.min(p.maxHunger, p.hunger + FOOD.berryHunger);
    p.eatT = FOOD.eatSeconds;
    addFloater(state, p.x, p.y - 26, `+${FOOD.berryHunger} hunger`, '#e86a8a');
    return EVENT_NONE;
  }
  pushLog(state, 'Nothing to eat — gather berries or hunt wolves.');
  return EVENT_NONE;
}

function spawnNightWolves(state) {
  const night = state.day;
  const count = wolvesForNight(night);
  const alphas = alphaForNight(night);
  for (let i = 0; i < count; i += 1) {
    const edge = state.random.int(0, 3);
    const x = edge === 0 ? 40 : edge === 1 ? WORLD_W - 40 : state.random.range(60, WORLD_W - 60);
    const y = edge === 2 ? 40 : edge === 3 ? WORLD_H - 40 : state.random.range(60, WORLD_H - 60);
    const alpha = i < alphas;
    state.wolves.push({
      x, y, radius: alpha ? WOLF.radius + 6 : WOLF.radius,
      health: alpha ? WOLF.health * 2.2 : WOLF.health,
      maxHealth: alpha ? WOLF.health * 2.2 : WOLF.health,
      biteT: state.random.next() * 0.5, flash: 0, alpha,
      seed: state.random.next() * TAU,
    });
  }
  state.stats.wolvesSeen += count;
}

function stepWorld(state, dt, move, use, mouseWorld, actions) {
  let events = EVENT_NONE;
  state.time += dt;
  const p = state.player;

  // Menus freeze the world: dawn choices and crafting are decided in peace.
  if (state.mode === 'dawn' || state.mode === 'craft') return events;

  // --- clock, day and night ---
  state.clock += dt;
  if (state.clock >= DAY_SECONDS) {
    state.clock = 0;
    state.day += 1;
    state.night = false;
    state.announcedNight = false;
    // Dawn sends the pack back into the pines.
    if (state.wolves.length > 0) {
      pushLog(state, 'Dawn breaks — the pack melts back into the pines.');
      state.wolves = [];
    }
    if (state.day > TOTAL_DAYS) {
      state.mode = 'win';
      return EVENT_WIN;
    }
    state.dawnChoices = drawDawnChoices(state.random);
    state.mode = 'dawn';
    if (state.shelter) {
      p.health = Math.min(p.maxHealth, p.health + 20);
      pushLog(state, 'Dawn breaks. Your lean-to let you rest: +20 health.');
    } else {
      pushLog(state, `Dawn of day ${state.day}. Choose a boon.`);
    }
    return EVENT_DAWN;
  }
  const wasNight = state.night;
  state.night = isNight(state);
  if (state.night && !wasNight) {
    events |= EVENT_NIGHT;
    pushLog(state, `Night ${state.day} falls — the wolves are coming.`);
    spawnNightWolves(state);
  }

  // --- weather: passing rain, day or night ---
  state.nextRain -= dt;
  if (state.nextRain <= 0 && state.rain <= 0) {
    state.rain = 10 + state.random.next() * 6;
    state.nextRain = 30 + state.random.next() * 30;
  }
  if (state.rain > 0) {
    state.rain -= dt;
    if (state.random.next() < dt * 22) {
      state.particles.push({
        x: p.x + state.random.range(-420, 420), y: p.y - 380,
        vx: -30, vy: 520, life: 0.8, max: 0.8, color: '#9db8d6', size: 1.6, rain: true,
      });
    }
  }

  // --- player movement ---
  const len = Math.hypot(move.x, move.y);
  if (len > 0) {
    const speed = PLAYER.speed * p.speedMul * (state.rain > 0 ? 0.94 : 1);
    p.x += (move.x / len) * speed * dt;
    p.y += (move.y / len) * speed * dt;
    p.faceX = move.x / len;
    p.faceY = move.y / len;
  }
  p.x = Math.max(30, Math.min(WORLD_W - 30, p.x));
  p.y = Math.max(30, Math.min(WORLD_H - 30, p.y));
  // Trunks and boulders are solid.
  for (const node of [...state.trees, ...state.rocks]) {
    if (!node.alive) continue;
    const d = dist(p.x, p.y, node.x, node.y);
    const min = node.radius * 0.7 + p.radius - 4;
    if (d < min && d > 0.01) {
      p.x = node.x + ((p.x - node.x) / d) * min;
      p.y = node.y + ((p.y - node.y) / d) * min;
    }
  }
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  p.eatT = Math.max(0, p.eatT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  if (p.swingT === 0) p.swing = 0;

  // --- actions from the input layer ---
  if (actions && (actions & 8)) events |= buildCampfire(state);
  if (actions && (actions & 16)) eatFood(state);
  if (actions && (actions & 4)) { state.mode = 'craft'; state.craftOpen = true; }
  if (use) events |= swingAt(state, mouseWorld);

  // --- hunger, starvation, fire warmth ---
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerPerSecond * dt);
  if (p.hunger <= 0) {
    p.health -= PLAYER.starvePerSecond * dt;
    if (state.random.next() < dt * 0.5) addFloater(state, p.x, p.y - 26, 'Starving!', '#ff6b6b');
  }
  for (const fire of state.fires) {
    if (dist(p.x, p.y, fire.x, fire.y) < PLAYER.fireWarmRadius && p.health < p.maxHealth) {
      p.health = Math.min(p.maxHealth, p.health + PLAYER.healNearFirePerSecond * dt);
    }
    // Campfire embers drift up.
    if (state.random.next() < dt * 14) {
      state.particles.push({
        x: fire.x + state.random.range(-8, 8), y: fire.y - 4,
        vx: state.random.range(-8, 8), vy: -46 - state.random.next() * 30,
        life: 0.7 + state.random.next() * 0.5, max: 1.2, color: state.random.pick(['#ff9f1c', '#ffbf69', '#ffd166']), size: 2 + state.random.next() * 2,
      });
    }
  }

  // --- bush regrowth ---
  for (const bush of state.bushes) {
    if (!bush.alive && bush.regrow > 0) {
      bush.regrow -= dt;
      if (bush.regrow <= 0) { bush.alive = true; bush.hits = bush.maxHits; }
    }
  }

  // --- wolves ---
  const fireRadius = 170 + (state.fireRadiusBonus ?? 0);
  const fear = WOLF.fireKeepOut + (state.wolfFearBonus ?? 0);
  for (const wolf of state.wolves) {
    wolf.flash = Math.max(0, wolf.flash - dt);
    wolf.biteT = Math.max(0, wolf.biteT - dt);
    const d = dist(wolf.x, wolf.y, p.x, p.y);
    const dirX = (p.x - wolf.x) / (d || 1);
    const dirY = (p.y - wolf.y) / (d || 1);
    // A lit fire holds the pack back — unless it is the alpha, or late night.
    let blocked = false;
    for (const fire of state.fires) {
      if (dist(wolf.x, wolf.y, fire.x, fire.y) < fear && !(wolf.alpha && state.day >= 4)) { blocked = true; break; }
    }
    const speed = (state.night ? WOLF.nightSpeed : WOLF.speed) * (wolf.alpha ? 1.12 : 1);
    if (blocked) {
      // Circle the fire, snarling, looking for an opening.
      const fire = state.fires[0];
      const a = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.7;
      wolf.x = fire.x + Math.cos(a) * fear;
      wolf.y = fire.y + Math.sin(a) * fear;
    } else if (d > WOLF.biteRange + wolf.radius) {
      // Stalk with a slight weave so the pack does not move in a straight line.
      const weave = Math.sin(state.time * 2.2 + wolf.seed) * 0.45;
      const wx = dirX - dirY * weave;
      const wy = dirY + dirX * weave;
      const wl = Math.hypot(wx, wy) || 1;
      wolf.x += (wx / wl) * speed * dt;
      wolf.y += (wy / wl) * speed * dt;
    } else if (wolf.biteT <= 0) {
      wolf.biteT = WOLF.biteSeconds;
      const dmg = Math.max(1, WOLF.biteDamage - p.armor);
      p.health -= dmg;
      p.hurtT = 0.35;
      addFloater(state, p.x, p.y - 26, `-${dmg}`, '#ff6b6b');
      burst(state, p.x, p.y, '#ff6b6b', 7, 100);
      events |= EVENT_HIT;
    }
  }

  // --- particles and floaters ---
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.rain ? 0 : 40 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
  for (const f of state.floaters) {
    f.y -= 34 * dt;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  // --- death ---
  if (p.health <= 0) {
    p.health = 0;
    state.mode = 'over';
    return events | EVENT_OVER;
  }
  return events;
}

// Called by the UI when the player picks a dawn boon (1, 2 or 3).
export function chooseDawnUpgrade(state, index) {
  const upgrade = state.dawnChoices[index];
  if (!upgrade) return null;
  const line = applyUpgrade(state, upgrade);
  pushLog(state, line);
  state.dawnChoices = [];
  state.mode = 'play';
  return line;
}

// Called by the UI when the player crafts from the craft menu.
export function craftFromMenu(state, id) {
  return craftRecipe(state, id);
}

export function closeCraft(state) {
  state.mode = 'play';
  state.craftOpen = false;
}
