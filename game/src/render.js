// Emberhold — everything the eye sees: the clearing, its pines and stones, the
// wolves, the player, the campfire light, and the HUD in the same hand-drawn
// art. Canvas 2D only, no image files: every sprite is drawn from shapes.
import { DAY_SECONDS, PLAYER, RECIPES, TOTAL_DAYS, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { daylight, isNight } from './world.js';
import { costText } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = back;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, w * clamp(frac, 0, 1), h, h / 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = VIEW_W;
  light.height = VIEW_H;
  const lctx = light.getContext('2d');
  let cam = { x: 0, y: 0 };

  function resize() {
    const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  }
  resize();
  window.addEventListener('resize', resize);

  function cameraFor(state) {
    const p = state.player;
    return {
      x: clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
      y: clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
    };
  }

  function drawGround(state) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    const dl = daylight(state);
    g.addColorStop(0, dl > 0.5 ? '#5d7d43' : '#42592f');
    g.addColorStop(1, dl > 0.5 ? '#4c6b38' : '#33482a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Worn dirt clearing at the centre, where Ash woke up.
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    ctx.fillStyle = dl > 0.5 ? 'rgba(150,118,74,0.55)' : 'rgba(96,76,48,0.5)';
    ctx.beginPath();
    ctx.ellipse(WORLD_W / 2, WORLD_H / 2, 210, 150, 0, 0, TAU);
    ctx.fill();
    // A still pond in the north-west, for the world to have weather in it.
    ctx.fillStyle = dl > 0.5 ? '#5b8fb0' : '#2c4a63';
    ctx.beginPath();
    ctx.ellipse(330, 210, 120, 74, 0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(330, 210, 96, 56, 0.4, 0.3, 2.2);
    ctx.stroke();
    ctx.restore();
  }

  function drawTufts(state) {
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (const tuft of state.grass) {
      const sway = Math.sin(state.time * 1.4 + tuft.phase) * 2;
      ctx.strokeStyle = daylight(state) > 0.5 ? '#6f9a4e' : '#3d5c31';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tuft.x, tuft.y);
      ctx.lineTo(tuft.x + sway - 3, tuft.y - 9);
      ctx.moveTo(tuft.x + 4, tuft.y);
      ctx.lineTo(tuft.x + 4 + sway, tuft.y - 11);
      ctx.moveTo(tuft.x + 8, tuft.y);
      ctx.lineTo(tuft.x + 8 + sway + 3, tuft.y - 8);
      ctx.stroke();
    }
    for (const f of state.flowers) {
      ctx.fillStyle = f.hue;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 3.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 1.4, 0, TAU);
      ctx.fill();
    }
    for (const s of state.stumps) {
      ctx.fillStyle = '#7a5a38';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 13, 9, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#a97e4f';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 9, 6, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTree(state, tree) {
    if (!tree.alive) return; // a felled tree leaves only its stump, drawn separately
    const sway = Math.sin(state.time * 1.1 + tree.phase) * tree.sway * 2;
    const dl = daylight(state);
    ctx.save();
    ctx.translate(tree.x, tree.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(4, 6, 26, 9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(-4, -6, 8, 16);
    const greens = dl > 0.5 ? ['#2f6b2f', '#357a35', '#2a5e2a'] : ['#1d4423', '#224e28', '#193d1f'];
    for (let i = 0; i < 3; i += 1) {
      const w = 34 - i * 9;
      const y = -8 - i * 20;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(-w / 2 + sway * (i + 1) * 0.3, y + 16);
      ctx.lineTo(sway * (i + 1) * 0.3, y - 14);
      ctx.lineTo(w / 2 + sway * (i + 1) * 0.3, y + 16);
      ctx.closePath();
      ctx.fill();
    }
    if (!tree.alive) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('×', 0, -52);
    } else if (tree.hits < tree.maxHits) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${tree.hits}/${tree.maxHits}`, 0, -58);
    }
    ctx.restore();
  }

  function drawRock(state, rock) {
    if (!rock.alive) return; // a mined-out rock leaves only rubble, drawn by the ground
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 24, 8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = daylight(state) > 0.5 ? '#8d949e' : '#565d68';
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.lineTo(-14, -16);
    ctx.lineTo(4, -22);
    ctx.lineTo(20, -8);
    ctx.lineTo(18, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(-14, -16);
    ctx.lineTo(4, -22);
    ctx.lineTo(10, -10);
    ctx.lineTo(-8, -6);
    ctx.closePath();
    ctx.fill();
    if (rock.hits < rock.maxHits) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${rock.hits}/${rock.maxHits}`, 0, -30);
    }
    ctx.restore();
  }

  function drawBush(state, bush) {
    ctx.save();
    ctx.translate(bush.x, bush.y);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 20, 7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = bush.alive ? (daylight(state) > 0.5 ? '#3f7d3a' : '#2a5230') : '#4a5a3a';
    ctx.beginPath();
    ctx.arc(-8, -2, 11, 0, TAU);
    ctx.arc(6, -6, 12, 0, TAU);
    ctx.arc(12, 2, 9, 0, TAU);
    ctx.fill();
    if (bush.alive) {
      ctx.fillStyle = '#e86a8a';
      for (const [bx, by] of [[-10, -6], [4, -12], [12, -2], [-2, 2]]) {
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, TAU);
        ctx.fill();
      }
      if (bush.hits < bush.maxHits) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${bush.hits}/${bush.maxHits}`, 0, -26);
      }
    }
    ctx.restore();
  }

  function drawFire(state, fire) {
    const flick = Math.sin(state.time * 11 + fire.x) * 2 + Math.sin(state.time * 23) * 1.2;
    ctx.save();
    ctx.translate(fire.x, fire.y);
    ctx.fillStyle = '#8d949e';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 16, Math.sin(a) * 11, 5, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, 4);
    ctx.lineTo(12, -4);
    ctx.moveTo(-12, -4);
    ctx.lineTo(12, 4);
    ctx.stroke();
    ctx.fillStyle = '#ff6b1a';
    ctx.beginPath();
    ctx.moveTo(0, -26 - flick);
    ctx.quadraticCurveTo(12, -8, 6, 2);
    ctx.quadraticCurveTo(0, 8, -6, 2);
    ctx.quadraticCurveTo(-12, -8, 0, -26 - flick);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -16 - flick * 0.6);
    ctx.quadraticCurveTo(7, -4, 3, 3);
    ctx.quadraticCurveTo(0, 6, -3, 3);
    ctx.quadraticCurveTo(-7, -4, 0, -16 - flick * 0.6);
    ctx.fill();
    ctx.restore();
  }

  function drawShelter(state) {
    const s = state.shelter;
    if (!s) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 46, 10, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-34, 6);
    ctx.lineTo(-10, -34);
    ctx.moveTo(34, 6);
    ctx.lineTo(10, -34);
    ctx.moveTo(-24, -16);
    ctx.lineTo(24, -16);
    ctx.stroke();
    ctx.fillStyle = '#a9804e';
    ctx.beginPath();
    ctx.moveTo(-36, -30);
    ctx.lineTo(0, -52);
    ctx.lineTo(36, -30);
    ctx.lineTo(28, -18);
    ctx.lineTo(-28, -18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a6a3e';
    ctx.beginPath();
    ctx.moveTo(-28, -18);
    ctx.lineTo(0, -36);
    ctx.lineTo(28, -18);
    ctx.lineTo(20, -12);
    ctx.lineTo(-20, -12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawWolf(state, wolf) {
    const run = Math.sin(state.time * 10 + wolf.seed) * 3;
    ctx.save();
    ctx.translate(wolf.x, wolf.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 20, 7, 0, 0, TAU);
    ctx.fill();
    const ang = Math.atan2(state.player.y - wolf.y, state.player.x - wolf.x);
    ctx.rotate(ang);
    const fur = wolf.alpha ? '#3a3f4a' : '#6d7686';
    const belly = wolf.alpha ? '#2b2f38' : '#9aa1ad';
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 12, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(14, 0, 11, 9, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, -7);
    ctx.lineTo(24, -13);
    ctx.lineTo(26, -5);
    ctx.closePath();
    ctx.moveTo(18, 7);
    ctx.lineTo(24, 13);
    ctx.lineTo(26, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = fur;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.quadraticCurveTo(-30, -6 + run, -32, -10 + run);
    ctx.stroke();
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(2, 5, 14, 5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = wolf.flash > 0 ? '#fff' : '#ff3b30';
    ctx.beginPath();
    ctx.arc(20, -3.4, 2.2, 0, TAU);
    ctx.arc(20, 3.4, 2.2, 0, TAU);
    ctx.fill();
    if (wolf.alpha) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ALPHA', 0, -24);
    }
    if (wolf.health < wolf.maxHealth) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(-18, -24, 36, 5);
      ctx.fillStyle = '#ff5a4e';
      ctx.fillRect(-18, -24, 36 * (wolf.health / wolf.maxHealth), 5);
    }
    ctx.restore();
  }

  function drawPlayer(state) {
    const p = state.player;
    const bob = Math.sin(state.time * 9) * 1.5;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.4);
    if (p.hurtT > 0) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(state.time * 40);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 16, 6, 0, 0, TAU);
    ctx.fill();
    // Cloak, hood and face of Ash the forager.
    ctx.fillStyle = '#2e7d6b';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(15, -12, 13, 8);
    ctx.quadraticCurveTo(0, 15, -13, 8);
    ctx.quadraticCurveTo(-15, -12, 0, -20);
    ctx.fill();
    ctx.fillStyle = '#256b5c';
    ctx.beginPath();
    ctx.arc(0, -10, 10, Math.PI, 0);
    ctx.quadraticCurveTo(10, 2, 0, 2);
    ctx.quadraticCurveTo(-10, 2, -10, -10);
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(0, -7, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(-2.4, -8, 1.3, 0, TAU);
    ctx.arc(2.4, -8, 1.3, 0, TAU);
    ctx.fill();
    // Axe swing arc.
    if (p.swing > 0) {
      const a0 = Math.atan2(p.faceY, p.faceX) - 0.9;
      const a1 = Math.atan2(p.faceY, p.faceX) + 0.9;
      ctx.strokeStyle = 'rgba(255,209,102,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 34, a0, a1);
      ctx.stroke();
      ctx.strokeStyle = '#8d949e';
      ctx.lineWidth = 3;
      const ma = (a0 + a1) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ma) * 14, Math.sin(ma) * 14);
      ctx.lineTo(Math.cos(ma) * 34, Math.sin(ma) * 34);
      ctx.stroke();
    }
    if (p.hasTorch) {
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.arc(12, 10, 4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(state) {
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      if (pt.rain) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - 3, pt.y + 12);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
      ctx.fillStyle = f.color;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawNight(state) {
    const dl = daylight(state);
    if (dl > 0.62 && state.rain <= 0) return;
    const dark = clamp((0.62 - dl) * 1.5, 0, 0.58);
    lctx.clearRect(0, 0, VIEW_W, VIEW_H);
    lctx.fillStyle = `rgba(6,10,34,${dark.toFixed(3)})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const holes = [];
    for (const fire of state.fires) holes.push({ x: fire.x - cam.x, y: fire.y - cam.y, r: 205 + (state.fireRadiusBonus ?? 0) });
    holes.push({ x: p.x - cam.x, y: p.y - cam.y, r: p.hasTorch ? 170 : 150 });
    for (const hole of holes) {
      const g = lctx.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(hole.x, hole.y, hole.r, 0, TAU);
      lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
    // Moon glow in the corner at night.
    if (isNight(state)) {
      ctx.fillStyle = '#f4f1de';
      ctx.beginPath();
      ctx.arc(VIEW_W - 90, 66, 22, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(244,241,222,0.25)';
      ctx.beginPath();
      ctx.arc(VIEW_W - 90, 66, 34, 0, TAU);
      ctx.fill();
    }
  }

  function drawHud(state, screen) {
    const p = state.player;
    // Top bar.
    ctx.fillStyle = 'rgba(12,16,12,0.72)';
    roundRect(ctx, 12, 10, VIEW_W - 24, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#f4f1de';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`DAY ${state.day} / ${TOTAL_DAYS}`, 26, 36);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(isNight(state) ? 'NIGHT — wolves hunt' : 'DAYLIGHT — gather & build', 26, 58);
    // Day clock: a sun/moon dial.
    const frac = state.clock / DAY_SECONDS;
    ctx.save();
    ctx.translate(300, 42);
    ctx.strokeStyle = '#f4f1de';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, TAU);
    ctx.stroke();
    const a = -Math.PI / 2 + frac * TAU;
    ctx.fillStyle = isNight(state) ? '#c9d4e8' : '#ffd166';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 20, Math.sin(a) * 20, 7, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#f4f1de';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isNight(state) ? 'night' : 'day', 300, 76);
    // Health + hunger.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f4f1de';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('HEALTH', 380, 30);
    bar(ctx, 448, 20, 170, 14, p.health / p.maxHealth, p.health > 30 ? '#58b368' : '#e4572e', 'rgba(0,0,0,0.6)');
    ctx.fillText('HUNGER', 380, 56);
    bar(ctx, 448, 46, 170, 14, p.hunger / p.maxHunger, '#e8963c', 'rgba(0,0,0,0.6)');
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${Math.ceil(p.health)}`, 622, 32);
    ctx.fillText(`${Math.ceil(p.hunger)}`, 622, 58);
    // Stock counters, each with a glyph drawn in code (no emoji font needed).
    const stock = [
      ['wood', state.stock.wood],
      ['stone', state.stock.stone],
      ['berry', state.stock.berry],
      ['meat', state.stock.meat],
    ];
    let sx = 680;
    for (const [kind, value] of stock) {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      roundRect(ctx, sx, 18, 128, 40, 8);
      ctx.fill();
      ctx.save();
      ctx.translate(sx + 20, 38);
      if (kind === 'wood') {
        ctx.fillStyle = '#8a5a2b';
        ctx.fillRect(-9, -5, 18, 10);
        ctx.fillStyle = '#c89b62';
        ctx.beginPath();
        ctx.arc(9, 0, 5, 0, TAU);
        ctx.fill();
      } else if (kind === 'stone') {
        ctx.fillStyle = '#9aa1ad';
        ctx.beginPath();
        ctx.moveTo(-9, 5);
        ctx.lineTo(-5, -7);
        ctx.lineTo(5, -6);
        ctx.lineTo(9, 4);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'berry') {
        ctx.fillStyle = '#e86a8a';
        ctx.beginPath();
        ctx.arc(-5, -2, 4, 0, TAU);
        ctx.arc(4, -4, 4, 0, TAU);
        ctx.arc(0, 5, 4, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = '#b06a3b';
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 6, 0.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#f4f1de';
        ctx.beginPath();
        ctx.arc(9, -5, 2.4, 0, TAU);
        ctx.arc(11, -7, 2.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#f4f1de';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(`${value}`, sx + 36, 36);
      ctx.fillStyle = '#b9c4a9';
      ctx.font = '11px sans-serif';
      ctx.fillText(kind, sx + 36, 52);
      sx += 138;
    }
    // Wolves left tonight.
    if (isNight(state)) {
      ctx.fillStyle = '#ff8a7a';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`WOLVES: ${state.wolves.length}`, VIEW_W - 26, 140);
      ctx.textAlign = 'left';
    }
    // Objective banner (hidden under the dawn / craft overlays).
    if (state.mode !== 'dawn' && state.mode !== 'craft') {
      const objective = state.day > TOTAL_DAYS
        ? 'You survived five dawns.'
        : state.shelter
          ? `Survive until dawn — Day ${state.day} of ${TOTAL_DAYS}. Shelter built.`
          : state.fires.length > 0
            ? `Survive until dawn — Day ${state.day} of ${TOTAL_DAYS}. Build a shelter.`
            : `Survive until dawn — Day ${state.day} of ${TOTAL_DAYS}. Build a campfire before night!`;
      ctx.font = 'bold 15px sans-serif';
      const ow = ctx.measureText(objective).width + 28;
      ctx.fillStyle = 'rgba(12,16,12,0.66)';
      roundRect(ctx, (VIEW_W - ow) / 2, 82, ow, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(objective, VIEW_W / 2, 102);
      ctx.textAlign = 'left';
    }
    // Hotbar: the four craftables, with costs and a drawn glyph each.
    const slots = [
      { id: 'campfire', key: '1', icon: 'fire' },
      { id: 'axe', key: '2', icon: 'axe' },
      { id: 'shelter', key: '3', icon: 'tent' },
      { id: 'bandage', key: '4', icon: 'bandage' },
    ];
    const bw = 150;
    const bx = (VIEW_W - bw * 4 - 30) / 2;
    slots.forEach((slot, i) => {
      const recipe = RECIPES.find((r) => r.id === slot.id);
      const x = bx + i * (bw + 10);
      const y = VIEW_H - 66;
      const owned = (slot.id === 'axe' && p.hasAxe) || (slot.id === 'shelter' && state.shelter);
      ctx.fillStyle = state.hotbar === i ? 'rgba(255,209,102,0.28)' : 'rgba(12,16,12,0.72)';
      roundRect(ctx, x, y, bw, 54, 9);
      ctx.fill();
      ctx.strokeStyle = state.hotbar === i ? '#ffd166' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = state.hotbar === i ? 2.5 : 1.5;
      roundRect(ctx, x, y, bw, 54, 9);
      ctx.stroke();
      ctx.save();
      ctx.translate(x + 20, y + 28);
      if (slot.icon === 'fire') {
        ctx.fillStyle = '#ff6b1a';
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.quadraticCurveTo(8, -2, 4, 5);
        ctx.quadraticCurveTo(0, 9, -4, 5);
        ctx.quadraticCurveTo(-8, -2, 0, -12);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.quadraticCurveTo(4, 0, 2, 4);
        ctx.quadraticCurveTo(0, 6, -2, 4);
        ctx.quadraticCurveTo(-4, 0, 0, -5);
        ctx.fill();
      } else if (slot.icon === 'axe') {
        ctx.strokeStyle = '#8a5a2b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-6, 9);
        ctx.lineTo(6, -9);
        ctx.stroke();
        ctx.fillStyle = '#9aa1ad';
        ctx.beginPath();
        ctx.moveTo(2, -12);
        ctx.lineTo(11, -7);
        ctx.lineTo(9, -1);
        ctx.lineTo(2, -5);
        ctx.closePath();
        ctx.fill();
      } else if (slot.icon === 'tent') {
        ctx.fillStyle = '#c98a4b';
        ctx.beginPath();
        ctx.moveTo(-11, 8);
        ctx.lineTo(0, -10);
        ctx.lineTo(11, 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#5e3a1a';
        ctx.beginPath();
        ctx.moveTo(-4, 8);
        ctx.lineTo(0, -1);
        ctx.lineTo(4, 8);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#f4f1de';
        ctx.save();
        ctx.rotate(-0.5);
        ctx.fillRect(-11, -4, 22, 8);
        ctx.fillStyle = '#e86a8a';
        ctx.beginPath();
        ctx.arc(-6, 0, 1.6, 0, TAU);
        ctx.arc(6, 0, 1.6, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      ctx.fillStyle = owned ? '#9be29b' : '#f4f1de';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(owned ? 'OWNED' : recipe.label, x + 36, y + 22);
      ctx.fillStyle = '#b9c4a9';
      ctx.font = '11px sans-serif';
      ctx.fillText(owned ? 'ready' : costText(recipe.cost), x + 36, y + 40);
      ctx.fillStyle = '#8fa08a';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`[${slot.key}]`, x + bw - 26, y + 16);
    });
    // Controls hint + log.
    ctx.fillStyle = 'rgba(12,16,12,0.6)';
    roundRect(ctx, 12, VIEW_H - 66, 300, 54, 9);
    ctx.fill();
    ctx.fillStyle = '#d8e0c8';
    ctx.font = '12px sans-serif';
    ctx.fillText('WASD move · Click chop / strike · Q eat', 24, VIEW_H - 44);
    ctx.fillText('C craft · B campfire · P pause · M mute', 24, VIEW_H - 26);
    ctx.font = '13px sans-serif';
    state.log.slice(-2).forEach((entry, i) => {
      ctx.fillStyle = 'rgba(12,16,12,0.55)';
      const w = ctx.measureText(entry.text).width + 20;
      roundRect(ctx, 12, VIEW_H - 128 - i * 26, w, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(entry.text, 22, VIEW_H - 112 - i * 26);
    });
    if (state.rain > 0) {
      ctx.fillStyle = '#cfe3f5';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Rain — the fire holds', VIEW_W - 26, 168);
      ctx.textAlign = 'left';
    }
    void screen;
  }

  function drawTitle(state, best) {
    ctx.fillStyle = '#101c12';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Painted pine silhouettes behind the title.
    ctx.fillStyle = '#1d3a22';
    for (let i = 0; i < 14; i += 1) {
      const x = i * 96 + 20;
      const h = 180 + ((i * 37) % 120);
      ctx.beginPath();
      ctx.moveTo(x - 42, VIEW_H);
      ctx.lineTo(x, VIEW_H - h);
      ctx.lineTo(x + 42, VIEW_H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(VIEW_W - 180, 120, 44, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,0.3)';
    ctx.beginPath();
    ctx.arc(VIEW_W - 180, 120, 66, 0, TAU);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff9f1c';
    ctx.font = 'bold 92px Georgia, serif';
    ctx.fillText('EMBERHOLD', VIEW_W / 2, 210);
    ctx.fillStyle = '#f4f1de';
    ctx.font = 'italic 26px Georgia, serif';
    ctx.fillText('Five days. One clearing. The wolves own the night.', VIEW_W / 2, 256);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('5 days · gather · craft · survive the wolves — a complete survival game', VIEW_W / 2, 288);
    ctx.fillStyle = 'rgba(12,16,12,0.78)';
    roundRect(ctx, VIEW_W / 2 - 330, 320, 660, 150, 12);
    ctx.fill();
    ctx.fillStyle = '#f4f1de';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('HOW TO SURVIVE', VIEW_W / 2, 350);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#d8e0c8';
    ctx.fillText('WASD / arrows — walk the clearing      Click — chop, mine, gather, strike', VIEW_W / 2, 382);
    ctx.fillText('B — build a campfire (8 wood + 4 stone)      C — crafting menu', VIEW_W / 2, 410);
    ctx.fillText('Q — eat berries or meat      1-4 — hotbar      P — pause      M — mute', VIEW_W / 2, 438);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('CLICK OR PRESS ENTER TO BEGIN', VIEW_W / 2, 520);
    ctx.fillStyle = '#b9c4a9';
    ctx.font = '14px sans-serif';
    ctx.fillText(best > 0 ? `Best run: survived to day ${best} of ${TOTAL_DAYS}` : 'Gather by day. Light a fire. Live to see five dawns.', VIEW_W / 2, 556);
    ctx.textAlign = 'left';
  }

  function drawDawn(state) {
    ctx.fillStyle = 'rgba(8,12,8,0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(`DAWN OF DAY ${state.day}`, VIEW_W / 2, 130);
    ctx.fillStyle = '#f4f1de';
    ctx.font = '20px sans-serif';
    ctx.fillText('You lived through the night. Choose one boon for the day ahead.', VIEW_W / 2, 172);
    const cw = 300;
    const ch = 240;
    const gap = 26;
    const total = cw * 3 + gap * 2;
    state.dawnChoices.forEach((choice, i) => {
      const x = (VIEW_W - total) / 2 + i * (cw + gap);
      const y = 220;
      ctx.fillStyle = 'rgba(244,241,222,0.94)';
      roundRect(ctx, x, y, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = 3;
      roundRect(ctx, x, y, cw, ch, 14);
      ctx.stroke();
      ctx.fillStyle = '#2e3d24';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(choice.label, x + cw / 2, y + 56);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = '#4a5a3e';
      const words = choice.blurb.split(' ');
      let line = '';
      let ly = y + 104;
      for (const word of words) {
        if (ctx.measureText(`${line} ${word}`).width > cw - 48) {
          ctx.fillText(line.trim(), x + cw / 2, ly);
          line = word;
          ly += 24;
        } else line += ` ${word}`;
      }
      ctx.fillText(line.trim(), x + cw / 2, ly);
      ctx.fillStyle = '#b3541e';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`PRESS ${i + 1}`, x + cw / 2, y + ch - 30);
    });
    ctx.fillStyle = '#b9c4a9';
    ctx.font = '15px sans-serif';
    ctx.fillText('Click a card or press 1, 2 or 3.', VIEW_W / 2, 520);
    ctx.textAlign = 'left';
  }

  function drawCraft(state) {
    ctx.fillStyle = 'rgba(8,12,8,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const pw = 640;
    const px = (VIEW_W - pw) / 2;
    const py = 110;
    ctx.fillStyle = 'rgba(244,241,222,0.97)';
    roundRect(ctx, px, py, pw, 420, 14);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2e3d24';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('CRAFTING', VIEW_W / 2, py + 46);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#4a5a3e';
    ctx.fillText(`You carry: ${state.stock.wood} wood · ${state.stock.stone} stone · ${state.stock.berry} berries · ${state.stock.meat} meat`, VIEW_W / 2, py + 76);
    RECIPES.forEach((recipe, i) => {
      const y = py + 100 + i * 62;
      const afford = (() => {
        try {
          return Object.entries(recipe.cost).every(([k, v]) => (state.stock[k] ?? 0) >= v);
        } catch { return false; }
      })();
      ctx.fillStyle = afford ? 'rgba(88,179,104,0.16)' : 'rgba(0,0,0,0.05)';
      roundRect(ctx, px + 24, y, pw - 48, 52, 9);
      ctx.fill();
      ctx.strokeStyle = afford ? '#58b368' : 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, px + 24, y, pw - 48, 52, 9);
      ctx.stroke();
      ctx.fillStyle = '#2e3d24';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}. ${recipe.label}`, px + 40, y + 22);
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#4a5a3e';
      ctx.fillText(recipe.blurb, px + 40, y + 42);
      ctx.textAlign = 'right';
      ctx.fillStyle = afford ? '#2e7d32' : '#b3541e';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(costText(recipe.cost), px + pw - 40, y + 32);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#4a5a3e';
    ctx.font = '15px sans-serif';
    ctx.fillText('Press 1-5 to craft · C or Esc to close', VIEW_W / 2, py + 100 + RECIPES.length * 62 + 6);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,8,0.7)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4f1de';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#d8e0c8';
    ctx.fillText('Press P or click to keep surviving.', VIEW_W / 2, VIEW_H / 2 + 30);
    ctx.textAlign = 'left';
  }

  function drawEnd(state, screen, best) {
    const won = screen === SCREEN_WIN;
    ctx.fillStyle = won ? 'rgba(20,32,16,0.86)' : 'rgba(16,8,10,0.86)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd166' : '#ff8a7a';
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText(won ? 'FIVE DAWNS SURVIVED' : 'THE COLD TAKES YOU', VIEW_W / 2, 200);
    ctx.fillStyle = '#f4f1de';
    ctx.font = '22px Georgia, serif';
    ctx.fillText(
      won ? 'Ash walks out of the clearing at sunrise, axe on her shoulder.' : 'The wolves feast, and the clearing forgets your name.',
      VIEW_W / 2, 248,
    );
    const s = state.stats;
    ctx.fillStyle = 'rgba(244,241,222,0.12)';
    roundRect(ctx, VIEW_W / 2 - 260, 290, 520, 150, 12);
    ctx.fill();
    ctx.fillStyle = '#f4f1de';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`DAYS SURVIVED   ${won ? TOTAL_DAYS : state.day - 1} / ${TOTAL_DAYS}`, VIEW_W / 2, 330);
    ctx.fillText(`WOLVES SLAIN   ${s.kills}`, VIEW_W / 2, 362);
    ctx.fillText(`HARVESTED   ${s.harvested}   ·   CRAFTED   ${s.crafted}`, VIEW_W / 2, 394);
    ctx.fillStyle = '#b9c4a9';
    ctx.font = '15px sans-serif';
    ctx.fillText(best > 0 ? `Best run: day ${best} of ${TOTAL_DAYS}` : '', VIEW_W / 2, 424);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', VIEW_W / 2, 500);
    ctx.textAlign = 'left';
  }

  function drawWorld(state) {
    cam = cameraFor(state);
    drawGround(state);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawTufts(state);
    const drawables = [];
    for (const t of state.trees) drawables.push({ y: t.y, draw: () => drawTree(state, t) });
    for (const r of state.rocks) drawables.push({ y: r.y, draw: () => drawRock(state, r) });
    for (const b of state.bushes) drawables.push({ y: b.y, draw: () => drawBush(state, b) });
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state) });
    for (const w of state.wolves) drawables.push({ y: w.y, draw: () => drawWolf(state, w) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    drawShelter(state);
    for (const fire of state.fires) drawFire(state, fire);
    drawParticles(state);
    ctx.restore();
    drawNight(state);
  }

  function draw(state, screen, best) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawWorld(state);
    drawHud(state, screen);
    if (state.mode === 'dawn' && screen === SCREEN_PLAY) drawDawn(state);
    if (state.mode === 'craft' && screen === SCREEN_PLAY) drawCraft(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER || screen === SCREEN_WIN) drawEnd(state, screen, best);
  }

  return {
    draw,
    camera() { return { x: cam.x, y: cam.y }; },
    viewSize() { return { w: VIEW_W, h: VIEW_H }; },
  };
}
