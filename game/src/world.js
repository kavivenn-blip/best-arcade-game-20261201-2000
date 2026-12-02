// The game's rules and state, with no drawing and no browser in it: the player's boat
// orbiting the lighthouse, the rotating beam, the coin rings, the ghost ships that hoard
// cannonballs, the drifting jellyfish, waves, score, lives, combo and FLASH. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.
import {
  ARENA, BEAM, CANNONBALL, COIN, GHOST, JELLY, KILAU, LIGHTHOUSE, LIVES, PLAYER, STEP, WAVES, WAVE_TABLE,
} from './config.js';

export const KIND_COIN = 0;
export const KIND_GHOST = 1;
export const KIND_JELLY = 2;
export const KIND_SHELL = 3;

export const EVENT_COIN = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_KILAU = 16;

export const DEATH_GHOST = 'RAMMED BY A GHOST SHIP';
export const DEATH_SHELL = 'HIT BY A CANNONBALL';
export const DEATH_JELLY = 'STUNG BY A JELLYFISH';
export const DEATH_TOWER = 'LIGHTHOUSE COLLAPSED';

const TAU = Math.PI * 2;

function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function angleTo(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

/** Smallest signed difference between two angles, in (-PI, PI]. */
function angleDifference(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

export function createWorld(random) {
  const player = {
    angle: -Math.PI / 2, orbitRadius: 205, x: 0, y: 0,
    invulnerable: 0, kilauTimer: 0, kilauCooldown: 0, kilauActive: 0,
  };
  const beam = { angle: 0.6, period: BEAM.basePeriod, countdown: 12 };
  const coins = [];
  const ghosts = [];
  const jellies = [];
  const shells = [];
  const particles = [];
  const state = {
    player, beam, coins, ghosts, jellies, shells, particles,
    score: 0, lives: LIVES, wave: 1, coinsCollected: 0, coinsTarget: WAVE_TABLE[0].target,
    combo: 0, comboTimer: 0, bestCombo: 0, orbitSpeed: 1, towerHp: 100,
    elapsed: 0, darkness: 0, deathReason: '', lastHitAt: -10, over: false, started: false,
  };

  function placePlayer() {
    player.x = ARENA.x + Math.cos(player.angle) * player.orbitRadius;
    player.y = ARENA.y + Math.sin(player.angle) * player.orbitRadius;
  }

  function coinOnRing(ringRadius, angle) {
    return {
      kind: KIND_COIN, active: true, angle, radius: ringRadius,
      x: ARENA.x + Math.cos(angle) * ringRadius,
      y: ARENA.y + Math.sin(angle) * ringRadius,
      outer: ringRadius >= COIN.outerRadius, bob: random() * TAU, taken: false,
    };
  }

  function spawnCoinRing() {
    for (let index = 0; index < coins.length; index += 1) coins[index].active = false;
    const ringRadii = [138, 172, 206, 240];
    for (let ring = 0; ring < ringRadii.length; ring += 1) {
      const count = 6 + ring * 2;
      for (let slot = 0; slot < count; slot += 1) {
        const angle = (slot / count) * TAU + ring * 0.35 + random() * 0.12;
        coins.push(coinOnRing(ringRadii[ring], angle));
      }
    }
  }

  function spawnGhost(angle, shellsHeld) {
    const orbitRadius = 258 + random() * 20;
    ghosts.push({
      kind: KIND_GHOST, active: true, angle, orbitRadius,
      x: ARENA.x + Math.cos(angle) * orbitRadius,
      y: ARENA.y + Math.sin(angle) * orbitRadius,
      shells: shellsHeld, hoardTimer: 0, aimTimer: 0, firing: false,
      frozen: 0, bob: random() * TAU, speed: GHOST.orbitSpeed * (0.8 + random() * 0.4),
    });
  }

  function spawnJelly(angle) {
    const orbitRadius = 130 + random() * 110;
    jellies.push({
      kind: KIND_JELLY, active: true, angle, orbitRadius,
      x: ARENA.x + Math.cos(angle) * orbitRadius,
      y: ARENA.y + Math.sin(angle) * orbitRadius,
      frozen: 0, pulse: random() * TAU, drift: 0.6 + random() * 0.8,
    });
  }

  function burst(x, y, colour, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const a = random() * TAU;
      const v = speed * (0.4 + random() * 0.8);
      particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.5 + random() * 0.4, maxLife: 0.9, colour, size: 2 + random() * 3,
      });
    }
  }

  function reset() {
    player.angle = -Math.PI / 2;
    player.orbitRadius = 205;
    player.invulnerable = 0;
    player.kilauTimer = 0;
    player.kilauCooldown = 0;
    player.kilauActive = 0;
    beam.angle = 0.6;
    beam.period = BEAM.basePeriod;
    beam.countdown = 12;
    coins.length = 0;
    ghosts.length = 0;
    jellies.length = 0;
    shells.length = 0;
    particles.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.coinsCollected = 0;
    state.coinsTarget = WAVE_TABLE[0].target;
    state.combo = 0;
    state.comboTimer = 0;
    state.bestCombo = 0;
    state.orbitSpeed = 1;
    state.towerHp = 100;
    state.elapsed = 0;
    state.darkness = 0;
    state.deathReason = '';
    state.lastHitAt = -10;
    state.over = false;
    state.started = false;
    placePlayer();
    spawnCoinRing();
    spawnWaveThreats();
  }

  function spawnWaveThreats() {
    const spec = WAVE_TABLE[state.wave - 1];
    ghosts.length = 0;
    jellies.length = 0;
    for (let index = 0; index < spec.ghosts; index += 1) {
      spawnGhost((index / spec.ghosts) * TAU + 0.7 + random() * 0.5, index === 0 ? 1 : 0);
    }
    for (let index = 0; index < spec.jellies; index += 1) {
      spawnJelly((index / spec.jellies) * TAU + random() * 0.8);
    }
    state.darkness = spec.darkness;
  }

  /** Is the point inside the rotating beam cone? */
  function inBeam(x, y) {
    const dx = x - LIGHTHOUSE.x;
    const dy = y - LIGHTHOUSE.lampY;
    if (Math.hypot(dx, dy) > BEAM.length) return false;
    return Math.abs(angleDifference(Math.atan2(dy, dx), beam.angle)) < BEAM.halfAngle;
  }

  function fireShells(ghost) {
    for (let index = 0; index < GHOST.maxShells; index += 1) {
      const aim = angleTo(ghost.x, ghost.y, LIGHTHOUSE.x, LIGHTHOUSE.baseY - 60) + (index - 1) * 0.12;
      shells.push({
        kind: KIND_SHELL, active: true, x: ghost.x, y: ghost.y,
        vx: Math.cos(aim) * CANNONBALL.speed, vy: Math.sin(aim) * CANNONBALL.speed,
        frozen: 0,
      });
    }
    ghost.shells = 0;
    ghost.firing = false;
    ghost.aimTimer = 0;
    ghost.hoardTimer = 0;
  }

  function hurtPlayer(reason) {
    if (player.invulnerable > 0 || state.over) return 0;
    state.lives -= 1;
    state.combo = 0;
    state.comboTimer = 0;
    player.invulnerable = PLAYER.invulnerable;
    state.lastHitAt = state.elapsed;
    burst(player.x, player.y, '#FF5A3C', 22, 260);
    state.deathReason = reason;
    if (state.lives <= 0) {
      state.over = true;
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function collectCoin(coin) {
    coin.active = false;
    coin.taken = true;
    state.coinsCollected += 1;
    state.combo = Math.min(COIN.maxCombo, state.combo + 1);
    state.comboTimer = COIN.comboWindow;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;
    const value = COIN.points * (coin.outer ? COIN.outerMultiplier : 1) * state.combo;
    state.score += value;
    burst(coin.x, coin.y, '#FFC93C', 10, 160);
    return EVENT_COIN;
  }

  /**
   * One fixed step. `steer` is -1/0/1 around the orbit, `radial` is -1/0/1 in/out,
   * `kilau` requests the flash. With `harmless` set (the title screen's backdrop) the
   * beam keeps sweeping but nothing can hurt the player and nothing scores.
   */
  function step(dt, steer, radial, kilau, harmless) {
    let events = 0;
    state.elapsed += dt;

    beam.angle = (beam.angle + (TAU / beam.period) * dt) % TAU;
    beam.countdown = Math.max(0, beam.period - ((state.elapsed % beam.period) + beam.period) % beam.period);

    // Orbit: steering changes the angle, radial input changes the ring. Both answer the same frame.
    const orbitRate = PLAYER.orbitSpeed * (1 + (state.wave - 1) * 0.08);
    player.angle += steer * orbitRate * dt;
    player.orbitRadius = Math.min(
      PLAYER.orbitRadiusMax,
      Math.max(PLAYER.orbitRadiusMin, player.orbitRadius + radial * PLAYER.radiusSpeed * dt),
    );
    // Orbit speed shown is the real angular speed against the wave-1 base rate.
    state.orbitSpeed = Math.max(0, Math.min(3.4, Math.round((Math.abs(steer) * orbitRate / 0.55) * 10) / 10));
    placePlayer();

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (player.kilauActive > 0) player.kilauActive = Math.max(0, player.kilauActive - dt);
    if (player.kilauCooldown > 0) {
      const recharge = inBeam(player.x, player.y) ? KILAU.rechargeInBeam : 1;
      player.kilauCooldown = Math.max(0, player.kilauCooldown - dt * recharge);
    }
    if (kilau && player.kilauCooldown <= 0 && player.kilauActive <= 0 && !state.over) {
      player.kilauActive = KILAU.activeSeconds;
      player.kilauCooldown = KILAU.cooldownSeconds;
      events |= EVENT_KILAU;
      for (const ghost of ghosts) {
        if (ghost.active && distance(ghost.x, ghost.y, player.x, player.y) < KILAU.radius) ghost.frozen = KILAU.freezeSeconds;
      }
      for (const jelly of jellies) {
        if (jelly.active && distance(jelly.x, jelly.y, player.x, player.y) < KILAU.radius) jelly.frozen = KILAU.freezeSeconds;
      }
      for (const coin of coins) {
        if (coin.active && distance(coin.x, coin.y, player.x, player.y) < KILAU.radius) events |= collectCoin(coin);
      }
      burst(player.x, player.y, '#19D3DA', 18, 220);
    }

    // The beam freezes whatever it touches; frozen things thaw after their timer runs out.
    for (const ghost of ghosts) {
      if (!ghost.active) continue;
      if (inBeam(ghost.x, ghost.y)) ghost.frozen = Math.max(ghost.frozen, BEAM.freezeSeconds);
      if (ghost.frozen > 0) { ghost.frozen -= dt; continue; }
      ghost.angle += ghost.speed * dt * 0.35;
      ghost.x = ARENA.x + Math.cos(ghost.angle) * ghost.orbitRadius;
      ghost.y = ARENA.y + Math.sin(ghost.angle) * ghost.orbitRadius;
      ghost.bob += dt;
      if (ghost.shells < GHOST.maxShells) {
        ghost.hoardTimer += dt;
        if (ghost.hoardTimer > 7) { ghost.shells += 1; ghost.hoardTimer = 0; }
      } else if (!ghost.firing) {
        ghost.firing = true;
        ghost.aimTimer = 0.9;
      }
      if (ghost.firing) {
        ghost.aimTimer -= dt;
        if (ghost.aimTimer <= 0) fireShells(ghost);
      }
    }

    for (const jelly of jellies) {
      if (!jelly.active) continue;
      if (inBeam(jelly.x, jelly.y)) jelly.frozen = Math.max(jelly.frozen, BEAM.freezeSeconds);
      if (jelly.frozen > 0) { jelly.frozen -= dt; continue; }
      jelly.pulse += dt * 2;
      const chase = angleTo(jelly.x, jelly.y, player.x, player.y);
      const speed = JELLY.driftSpeed + (state.wave - 1) * 3;
      jelly.x += Math.cos(chase) * speed * jelly.drift * dt;
      jelly.y += Math.sin(chase) * speed * jelly.drift * dt;
      const fromCentre = distance(jelly.x, jelly.y, ARENA.x, ARENA.y);
      if (fromCentre > ARENA.radius - 6) {
        jelly.x = ARENA.x + ((jelly.x - ARENA.x) / fromCentre) * (ARENA.radius - 6);
        jelly.y = ARENA.y + ((jelly.y - ARENA.y) / fromCentre) * (ARENA.radius - 6);
      }
    }

    for (const shell of shells) {
      if (!shell.active) continue;
      if (inBeam(shell.x, shell.y)) shell.frozen = Math.max(shell.frozen, BEAM.freezeSeconds);
      if (shell.frozen > 0) { shell.frozen -= dt; continue; }
      shell.x += shell.vx * dt;
      shell.y += shell.vy * dt;
      if (distance(shell.x, shell.y, LIGHTHOUSE.x, LIGHTHOUSE.baseY - 90) < 52) {
        shell.active = false;
        state.towerHp = Math.max(0, state.towerHp - 8);
        burst(shell.x, shell.y, '#FF5A3C', 14, 200);
        if (state.towerHp <= 0 && !state.over) {
          state.deathReason = DEATH_TOWER;
          state.over = true;
          events |= EVENT_OVER;
        }
        continue;
      }
      if (shell.x < 0 || shell.x > 1280 || shell.y < 0 || shell.y > 720) shell.active = false;
      else if (!harmless && distance(shell.x, shell.y, player.x, player.y) < CANNONBALL.radius + PLAYER.radius * 0.6) {
        shell.active = false;
        events |= hurtPlayer(DEATH_SHELL);
      }
    }

    for (const coin of coins) {
      if (!coin.active) continue;
      coin.bob += dt * 2;
      if (!harmless && distance(coin.x, coin.y, player.x, player.y) < COIN.radius + PLAYER.radius * 0.6) {
        events |= collectCoin(coin);
      }
    }

    if (!harmless) {
      for (const ghost of ghosts) {
        if (ghost.active && ghost.frozen <= 0 && distance(ghost.x, ghost.y, player.x, player.y) < GHOST.radius * 0.8 + PLAYER.radius * 0.6) {
          events |= hurtPlayer(DEATH_GHOST);
          break;
        }
      }
      for (const jelly of jellies) {
        if (jelly.active && jelly.frozen <= 0 && distance(jelly.x, jelly.y, player.x, player.y) < JELLY.radius + PLAYER.radius * 0.6) {
          events |= hurtPlayer(DEATH_JELLY);
          break;
        }
      }
    }

    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const p = particles[index];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(index, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }

    if (!harmless && !state.over && state.coinsCollected >= state.coinsTarget) {
      if (state.wave >= WAVES) {
        state.over = true;
        state.deathReason = '';
        events |= EVENT_OVER;
      } else {
        state.wave += 1;
        state.coinsCollected = 0;
        state.coinsTarget = WAVE_TABLE[state.wave - 1].target;
        beam.period = Math.max(5, BEAM.basePeriod - (state.wave - 1) * 0.6);
        spawnCoinRing();
        spawnWaveThreats();
        events |= EVENT_WAVE;
      }
    }

    return events;
  }

  reset();
  return {
    state, reset, step, inBeam,
    /** The player's FLASH cooldown as 0..1 (1 = ready). */
    kilauReady() { return player.kilauCooldown <= 0 ? 1 : 1 - player.kilauCooldown / KILAU.cooldownSeconds; },
  };
}
