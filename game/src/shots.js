// The screenshot scenes behind ?shot=cover|keputusan|eskalasi|gameover. Each one starts from a
// fresh world with a fixed seed, then places every coin, ghost and jellyfish at fixed
// coordinates and writes the locked numbers from konsep.md §8 straight into the state, so
// the same seed always gives the same frame. Nothing here steps the simulation: the frame
// is frozen, and the beam angle, the FLASH state and the elapsed clock are fixed literals.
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

/**
 * The title screen's footer band (kritik-L3 P1-1): the two footer lines live at
 * y 596 and y 628, centred on x 640. Nothing staged may cover them. Coins are
 * guarded in every shot (their HUD numbers come from SHOT_NUMBERS, so thinning a
 * ring changes no locked number); ghosts and jellyfish are guarded only on the
 * cover, where the footer text lives — in the other shots the same band holds the
 * decision scene (shot 2) and the escalation swarm (shot 3), and there is no
 * footer text there to cover.
 */
function inFooterBand(x, y) {
  return x > 250 && x < 1030 && y > 580 && y < 660;
}

// True while stageCover is placing objects; false for the other shots.
let guardFooter = false;

function placeCoin(world, theta, radius) {
  const x = ARENA.x + Math.cos(theta) * radius;
  const y = ARENA.y + Math.sin(theta) * radius;
  // Keep coins out of the old title plate's rectangle (cover only): x 250..1030, y < 218.
  // The plate is no longer drawn on the cover (loop-back 2), but the guard stays so
  // the staged coin layout — and the D2a/D2b counts built on it — do not move.
  if (x > 250 && x < 1030 && y < 218) return;
  // Keep coins out of the footer band too, in every shot.
  if (inFooterBand(x, y)) return;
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
  const x = ARENA.x + Math.cos(theta) * radius;
  const y = ARENA.y + Math.sin(theta) * radius;
  // On the cover, keep ghost ships (hull + sail + mast, ~48 px past the centre)
  // out of the footer band: the old centre-only guard let the theta 2.4 ship's
  // hull corner reach y ~603, crowding the "ORBIT" glyphs from above (the text
  // is drawn last so no glyph was covered, but the sail tip sat on the text's
  // line box — kritik-L3-ulang S-baru-1, L4).
  if (guardFooter && x > 250 && x < 1030 && y + 48 > 580) return;
  world.state.ghosts.push({
    kind: 1, active: true, angle: theta, orbitRadius: radius,
    x, y,
    shells, hoardTimer: 0, aimTimer: 0.9, firing: Boolean(firing),
    frozen, bob: theta, speed: 0.12,
  });
}

function placeJelly(world, theta, radius, frozen) {
  const x = ARENA.x + Math.cos(theta) * radius;
  const y = ARENA.y + Math.sin(theta) * radius;
  if (guardFooter && inFooterBand(x, y)) return;
  world.state.jellies.push({
    kind: 2, active: true, angle: theta, orbitRadius: radius,
    x, y,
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
  guardFooter = true;
  // The busiest frame: full coin rings, four ghost ships, two jellyfish, the player
  // riding the tip of the beam.
  placeCoinRing(world, [138, 172, 206, 240], [8, 10, 12, 14]);
  placePlayer(world, 0.35, 205);
  world.state.beam.angle = beamAngleFor(0.35, 205);
  placeGhost(world, 0.5, 265, 1, 2, false);
  // The second ghost used to sit at theta 1.9, radius 268 (x ~554, y ~643) — inside
  // the footer band, its sail covered the footer line (kritik-L3 P1-1). It is moved
  // to theta 2.9, radius 268 (x ~380, y ~454, open sea, clear of footer and plate)
  // so the cover keeps its four ghost ships.
  placeGhost(world, 2.9, 268, 2, 0, false);
  // The third ghost used to sit at theta 2.4, radius 262 (centre x ~447, y ~567):
  // its hull corner reached y ~603, into the footer text's line box above "ORBIT"
  // (kritik-L3-ulang S-baru-1). It moves to theta 2.55, radius 250 (x ~432,
  // y ~529; sprite bottom ~577, clear of the band) — same open-sea side, still
  // four ghost ships.
  placeGhost(world, 2.55, 250, 0, 0, false);
  placeGhost(world, -2.7, 270, 1, 0, false);
  placeJelly(world, 0.7, 220, 2);
  placeJelly(world, -1.1, 190, 0);
  setNumbers(world, 'cover', { kilauCooldown: 0, elapsed: 40, darkness: 0.12 });
  // Pure-gameplay cover (cek-independen loop-back 2): the renderer skips the title
  // plate and the "PRESS SPACE" line for this scene only — the live title screen
  // is untouched, and every staged number/object stays exactly as listed.
  return { screen: SCREEN_TITLE, best: 0, cover: true };
}

function stageKeputusan(world) {
  clearThreats(world);
  guardFooter = false;
  // M2a: the player sits safe inside the beam while three gold coins wait outside it
  // and a ghost ship, fully loaded (3/3), draws its aim line. FLASH is on cooldown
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
  guardFooter = false;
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
  guardFooter = false;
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
 * is cover) and return the screen to draw over it and the best score to show. The cover
 * additionally returns `cover: true`, which tells the renderer to skip the title plate
 * and the "PRESS SPACE" line for that scene only.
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
