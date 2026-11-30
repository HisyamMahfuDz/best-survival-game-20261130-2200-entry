// Emberhold — crafting and dawn upgrades: what each recipe costs, whether the
// player can afford it, and what a dawn choice does. The world owns the
// inventory; this file owns the rules for spending it.
import { DAWN_UPGRADES, RECIPES } from './config.js';

// The player's carried stock: wood, stone, berries and wolf meat.
export function emptyStock() {
  return { wood: 0, stone: 0, berry: 0, meat: 0 };
}

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) ?? null;
}

export function canAfford(stock, cost) {
  return Object.entries(cost).every(([k, v]) => (stock[k] ?? 0) >= v);
}

export function payCost(stock, cost) {
  for (const [k, v] of Object.entries(cost)) stock[k] -= v;
}

export function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
}

// Three different dawn upgrades, drawn from the deck by the world's random
// source so each morning offers a fresh choice.
export function drawDawnChoices(random) {
  const deck = [...DAWN_UPGRADES];
  const choices = [];
  while (choices.length < 3 && deck.length > 0) {
    choices.push(deck.splice(Math.floor(random.next() * deck.length), 1)[0]);
  }
  return choices;
}

// Apply one dawn upgrade to the world state; returns a line for the log.
export function applyUpgrade(state, upgrade) {
  const p = state.player;
  if (upgrade.id === 'hearty') {
    p.maxHealth += 25;
    p.health = Math.min(p.maxHealth, p.health + 25);
    return 'Hearty Stew: +25 max health, healed 25.';
  }
  if (upgrade.id === 'swift') {
    p.speedMul = (p.speedMul ?? 1) * 1.18;
    return 'Swift Boots: you move 18% faster.';
  }
  if (upgrade.id === 'sharpened') {
    p.damageBonus = (p.damageBonus ?? 0) + 6;
    return 'Sharpened Edge: +6 axe damage.';
  }
  if (upgrade.id === 'forager') {
    p.yieldBonus = (p.yieldBonus ?? 0) + 1;
    return 'Forager Eyes: +1 from every harvest.';
  }
  if (upgrade.id === 'ember') {
    state.fireRadiusBonus = (state.fireRadiusBonus ?? 0) + 60;
    state.wolfFearBonus = (state.wolfFearBonus ?? 0) + 40;
    return 'Ember Heart: campfires burn wider and wolves fear them more.';
  }
  if (upgrade.id === 'thick') {
    p.armor = (p.armor ?? 0) + 3;
    return 'Thick Hide: wolf bites hurt 3 less.';
  }
  return 'A quiet morning.';
}
