// Emberhold — tunables in one place: the world, the clock, the costs and the
// creatures. Every number a designer would reach for lives here, so a balance
// pass touches this file and nothing else.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 1760;
export const WORLD_H = 1120;
export const BEST_KEY = 'emberhold.bestDays';

// A full day (daylight + night) lasts this long in seconds; five days win.
export const DAY_SECONDS = 80;
export const DAY_LENGTH = DAY_SECONDS * 0.55;
export const TOTAL_DAYS = 5;

// The player, a forager called Ash who washed up in the pine clearing.
export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  hungerPerSecond: 100 / (DAY_SECONDS * 2.2),
  starvePerSecond: 4,
  chopRange: 96,
  chopSeconds: 0.55,
  attackSeconds: 0.38,
  attackDamage: 12,
  attackRange: 78,
  healNearFirePerSecond: 3,
  fireWarmRadius: 190,
};

export const WOLF = {
  radius: 15,
  speed: 132,
  nightSpeed: 158,
  health: 34,
  biteDamage: 9,
  biteSeconds: 0.9,
  biteRange: 34,
  // Wolves keep this far from a lit campfire unless starving (late nights).
  fireKeepOut: 150,
  meatDrop: 2,
};

// What the clearing holds at dawn on day one.
export const SPAWN = {
  trees: 26,
  rocks: 14,
  bushes: 12,
  grassTufts: 90,
  flowers: 34,
  stumps: 6,
};

export const HARVEST = {
  treeWood: 3,
  treeHits: 3,
  rockStone: 3,
  rockHits: 3,
  bushBerries: 2,
  bushHits: 2,
};

export const FOOD = {
  berryHunger: 14,
  meatHunger: 26,
  eatSeconds: 0.5,
};

// Crafting recipes: id, label, cost, what it does. Shown in the craft menu.
export const RECIPES = [
  { id: 'campfire', label: 'Campfire', cost: { wood: 8, stone: 4 }, blurb: 'Light + warmth. Wolves keep away.' },
  { id: 'axe', label: 'Stone Axe', cost: { wood: 4, stone: 2 }, blurb: 'Chop + attack twice as fast.' },
  { id: 'shelter', label: 'Lean-to Shelter', cost: { wood: 20, stone: 10 }, blurb: 'Sleep safe: heals at dawn.' },
  { id: 'bandage', label: 'Moss Bandage', cost: { berry: 3 }, blurb: 'Heal 30 health now.' },
  { id: 'torch', label: 'Pine Torch', cost: { wood: 2 }, blurb: 'Carry light into the dark.' },
];

// Dawn upgrades: pick one of three each morning. Shown as cards.
export const DAWN_UPGRADES = [
  { id: 'hearty', label: 'Hearty Stew', blurb: '+25 max health, heal 25 now' },
  { id: 'swift', label: 'Swift Boots', blurb: '+18% move speed, forever' },
  { id: 'sharpened', label: 'Sharpened Edge', blurb: '+6 attack damage, forever' },
  { id: 'forager', label: 'Forager Eyes', blurb: '+1 yield from every harvest' },
  { id: 'ember', label: 'Ember Heart', blurb: 'Campfire light +60, wolves fear it more' },
  { id: 'thick', label: 'Thick Hide', blurb: 'Wolves bite for 3 less' },
];

// How many wolves the night brings, by night number.
export function wolvesForNight(night) {
  return 3 + night * 2;
}
// The big one that leads the pack from night three on.
export function alphaForNight(night) {
  return night >= 3 ? 1 : 0;
}
