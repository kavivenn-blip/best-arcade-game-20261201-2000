// The screenshot scenes behind ?shot=cover|keputusan|eskalasi|gameover. Each one starts from a
// fresh world with a fixed seed, then places every coin, ghost and jellyfish at fixed
// coordinates and writes the locked numbers from konsep.md §8 straight into the state, so
// the same seed always gives the same frame. Nothing here steps the simulation: the frame
// is frozen, and the beam angle, the Kilau state and the elapsed clock are fixed literals.
import { ARENA, COIN, LIGHTHOUSE, SHOT_NUMBERS, SHOT_SEEDS } from './config.js';
import { DEATH_GHOST } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TAU = Math.PI * 2;

/** Beam angle from the lamp that passes over a point at arena angle `theta`, radius `radius`. */
function beamAngleFor(theta, radius) {
  const x = ARENA.x + Math.cos(theta) * radius;
  const y = ARENA.y + Math.sin(theta) * radius;
  return Math.atan2(y - LIGHTHOUSE.lampY, x - LIGHTHOUSE.x);
}

function placeCoin(world, theta, radius) {
  const x = ARENA.x + Math.cos(theta) * radius;
  const y = ARENA.y + Math.sin(theta) * radius;
  // Keep coins out of the title plate's rectangle (cover only): x 250..1030, y < 218.
  if (x > 250 && x < 1030 && y < 218) return;
  world.state.coins.push({
    kind: 0, active: true, angle: theta, radius,
    x, y, outer: radius >= COIN.outerRadius, bob: theta * 2, taken: false,
  });
}

function placeCoinRing(world, radii, perRing) {
  for (let ring = 0; ring < radii.length; ring += 1) {
    const count = perRing[ring];
    for (let slot = 0; slot < count; slot += 1) {
      placeCoin(world, (slot / count) * TAU + ring * 0.4, radii[ring]);
    }
  }
}

function placeGhost(world, theta, radius, shells, frozen, firing) {
  world.state.ghosts.push({
    kind: 1, active: true, angle: theta, orbitRadius: radius,
    x: ARENA.x + Math.cos(theta) * radius,
    y: ARENA.y + Math.sin(theta) * radius,
    shells, hoardTimer: 0, aimTimer: 0.9, firing: Boolean(firing),
    frozen, bob: theta, speed: 0.12,
  });
}

function placeJelly(world, theta, radius, frozen) {
  world.state.jellies.push({
    kind: 2, active: true, angle: theta, orbitRadius: radius,
    x: ARENA.x + Math.cos(theta) * radius,
    y: ARENA.y + Math.sin(theta) * radius,
    frozen, pulse: theta * 3, drift: 0.8,
  });
}

function placePlayer(world, theta, radius) {
  const player = world.state.player;
  player.angle = theta;
  player.orbitRadius = radius;
  player.x = ARENA.x + Math.cos(theta) * radius;
  player.y = ARENA.y + Math.sin(theta) * radius;
  player.invulnerable = 0;
  player.kilauActive = 0;
}

function setNumbers(world, shot, overrides) {
  const state = world.state;
  const n = SHOT_NUMBERS[shot];
  state.wave = n.wave;
  state.score = n.score;
  state.lives = n.lives;
  state.coinsCollected = n.coins;
  state.coinsTarget = n.target;
  state.combo = n.combo;
  state.bestCombo = Math.max(n.combo, overrides.bestCombo || 0);
  state.orbitSpeed = n.orbit;
  state.towerHp = n.hp;
  state.beam.countdown = n.beamSeconds;
  Object.assign(state, overrides.state || {});
  if (overrides.kilauCooldown !== undefined) state.player.kilauCooldown = overrides.kilauCooldown;
  if (overrides.elapsed !== undefined) state.elapsed = overrides.elapsed;
  if (overrides.darkness !== undefined) state.darkness = overrides.darkness;
  if (overrides.beamPeriod !== undefined) state.beam.period = overrides.beamPeriod;
  if (overrides.beamAngle !== undefined) state.beam.angle = overrides.beamAngle;
}

function clearThreats(world) {
  world.state.coins.length = 0;
  world.state.ghosts.length = 0;
  world.state.jellies.length = 0;
  world.state.shells.length = 0;
  world.state.particles.length = 0;
}

function stageCover(world) {
  clearThreats(world);
  // The busiest frame: full coin rings, four ghost ships, two jellyfish, the player
  // riding the tip of the beam.
  placeCoinRing(world, [138, 172, 206, 240], [8, 10, 12, 14]);
  placePlayer(world, 0.35, 205);
  world.state.beam.angle = beamAngleFor(0.35, 205);
  placeGhost(world, 0.5, 265, 1, 2, false);
  placeGhost(world, 1.9, 268, 2, 0, false);
  placeGhost(world, 2.4, 262, 0, 0, false);
  placeGhost(world, -2.7, 270, 1, 0, false);
  placeJelly(world, 0.7, 220, 2);
  placeJelly(world, -1.1, 190, 0);
  setNumbers(world, 'cover', { kilauCooldown: 0, elapsed: 40, darkness: 0.12 });
  return { screen: SCREEN_TITLE, best: 0 };
}

function stageKeputusan(world) {
  clearThreats(world);
  // M2a: the player sits safe inside the beam while three gold coins wait outside it
  // and a ghost ship, fully loaded (3/3), draws its aim line. Kilau is on cooldown
  // and only one life is left — the choice is real.
  placeCoinRing(world, [138, 172, 206], [6, 8, 10]);
  placeCoin(world, 2.8, 240);
  placeCoin(world, 3.0, 240);
  placeCoin(world, 3.2, 240);
  placePlayer(world, -0.6, 180);
  world.state.beam.angle = beamAngleFor(-0.6, 180);
  placeGhost(world, 1.1, 265, 3, 0, true);
  placeGhost(world, -2.6, 268, 1, 0, false);
  placeJelly(world, -0.3, 210, 2);
  placeJelly(world, 2.2, 200, 0);
  setNumbers(world, 'keputusan', { kilauCooldown: 4, elapsed: 12, darkness: 0.18 });
  return { screen: SCREEN_PLAY, best: 18900 };
}

function stageEskalasi(world) {
  clearThreats(world);
  // Wave 6: a faster beam, a darker sea, a farther coin ring, two ghost ships
  // (one spent down to a single shell after firing) and a swarm of four jellyfish.
  placeCoinRing(world, [172, 206, 240], [8, 12, 16]);
  placePlayer(world, 2.6, 220);
  world.state.beam.angle = beamAngleFor(2.6, 220);
  placeGhost(world, 1.2, 265, 1, 0, false);
  placeGhost(world, -2.68, 270, 2, 0, false);
  placeJelly(world, 0.4, 200, 0);
  placeJelly(world, 1.9, 180, 0);
  placeJelly(world, 3.4, 230, 0);
  placeJelly(world, -0.8, 210, 0);
  setNumbers(world, 'eskalasi', { kilauCooldown: 0, elapsed: 25, darkness: 0.3, beamPeriod: 5.4 });
  return { screen: SCREEN_PLAY, best: 31200 };
}

function stageGameOver(world) {
  clearThreats(world);
  // The killer ghost sits below the panel, joined to it by the arrow the renderer draws.
  placeCoinRing(world, [172, 206], [6, 8]);
  placePlayer(world, 1.15, 215);
  world.state.beam.angle = beamAngleFor(1.15, 215);
  placeGhost(world, 1.35, 270, 0, 0, false);
  placeGhost(world, 2.2, 265, 2, 0, false);
  placeJelly(world, 1.9, 230, 0);
  const state = world.state;
  state.deathReason = DEATH_GHOST;
  setNumbers(world, 'gameover', {
    kilauCooldown: 2, elapsed: 33, darkness: 0.3, bestCombo: 8,
  });
  return { screen: SCREEN_OVER, best: 29800 };
}

/**
 * Set `world` to the named scene (cover, keputusan, eskalasi or gameover; any other name
 * is cover) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'keputusan') return stageKeputusan(world);
  if (name === 'eskalasi') return stageEskalasi(world);
  if (name === 'gameover') return stageGameOver(world);
  return stageCover(world);
}

export const SHOT_NAMES = ['cover', 'keputusan', 'eskalasi', 'gameover'];
export { SHOT_SEEDS };
