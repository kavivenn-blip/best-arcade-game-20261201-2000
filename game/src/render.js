// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour.
// One light source (the beam) + one dusk sun: cel shading, hard shadows cast away from the
// beam, contact shadows under boats, rim light on the beam side of the tower. Flat-bold shapes,
// two-tone shading, no gradients except sky, sea and beam. All text uses the local OFL faces.
import {
  ARENA, BEAM, CANNONBALL, COIN, FIELD, FONT_DISPLAY, FONT_TEXT, GHOST, JELLY, KILAU,
  LIGHTHOUSE, LIVES, PALETTE, PLAYER,
} from './config.js';
import { KIND_COIN, KIND_GHOST, KIND_JELLY, KIND_SHELL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function formatScore(value) {
  return value.toLocaleString('en-US');
}

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.arcTo(x + width, y, x + width, y + radius, radius);
  context.lineTo(x + width, y + height - radius);
  context.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  context.lineTo(x + radius, y + height);
  context.arcTo(x, y + height, x, y + height - radius, radius);
  context.lineTo(x, y + radius);
  context.arcTo(x, y, x + radius, y, radius);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  // Fixed wave-arc marks on the sea, from a constant seed, so the backdrop never changes.
  const seaMarks = [];
  {
    let seed = 7;
    const next = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let index = 0; index < 46; index += 1) {
      const angle = next() * TAU;
      const radius = 60 + next() * 330;
      seaMarks.push({
        x: ARENA.x + Math.cos(angle) * radius,
        y: ARENA.y + Math.sin(angle) * radius * 0.92,
        size: 10 + next() * 22, arc: 0.6 + next() * 1.4, alpha: 0.05 + next() * 0.08,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function fontKey(size, display) {
    const key = `${display ? 'd' : 't'}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${display ? FONT_DISPLAY : FONT_TEXT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, display) {
    context.font = fontKey(size, display);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  /** Title text with a hard navy outline and a gold drop shadow, tilted -2 degrees. */
  function displayTitle(value, x, y, size) {
    context.save();
    context.translate(x, y);
    context.rotate(-0.035);
    context.font = fontKey(size, true);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.lineWidth = size * 0.14;
    context.strokeStyle = PALETTE.navyDeep;
    context.strokeText(value, 3, 4);
    context.fillStyle = PALETTE.gold;
    context.fillText(value, 3, 4);
    context.fillStyle = PALETTE.cream;
    context.fillText(value, 0, 0);
    context.restore();
  }

  function panel(x, y, width, height) {
    context.fillStyle = 'rgba(11, 30, 56, 0.88)';
    roundRect(context, x, y, width, height, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
  }

  function bar(x, y, width, height, fraction, fill, empty) {
    context.fillStyle = empty;
    roundRect(context, x, y, width, height, height / 2);
    context.fill();
    if (fraction > 0) {
      context.fillStyle = fill;
      roundRect(context, x, y, Math.max(height, width * Math.min(1, fraction)), height, height / 2);
      context.fill();
    }
  }

  // ---- backdrop: dusk sky (coral-orange), blue sea, gold sandbanks — three hue families ----

  function drawBackdrop() {
    // Sky: a dusk gradient held inside the orange hue family (15–45°) so the sky
    // reads as one rona, distinct from the blue sea and the yellow land (D4).
    const sky = context.createLinearGradient(0, 0, 0, 150);
    sky.addColorStop(0, '#EE5A1F');
    sky.addColorStop(0.55, PALETTE.dusk);
    sky.addColorStop(1, PALETTE.navy);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, 150);

    // Low dusk sun in the gap between the centre and right HUD panels (x 840–986),
    // so no panel cuts it into a stray gold bar: the old sun at (1120, 118) sat
    // behind the top-right panel and only a flat gold sliver showed below it
    // (kritik-L4 playtest Q4-1, visible in all four shots + live play).
    const sun = context.createRadialGradient(913, 82, 6, 913, 82, 90);
    sun.addColorStop(0, 'rgba(255, 225, 77, 0.95)');
    sun.addColorStop(0.5, 'rgba(255, 122, 69, 0.55)');
    sun.addColorStop(1, 'rgba(255, 122, 69, 0)');
    context.fillStyle = sun;
    context.fillRect(793, 0, 240, 220);
    context.fillStyle = '#FFE14D';
    context.beginPath();
    context.arc(913, 82, 26, 0, TAU);
    context.fill();

    // Sea.
    const sea = context.createLinearGradient(0, 120, 0, FIELD.height);
    sea.addColorStop(0, PALETTE.sea);
    sea.addColorStop(1, PALETTE.navyDeep);
    context.fillStyle = sea;
    context.fillRect(0, 120, FIELD.width, FIELD.height - 120);

    // Gold reflection path under the sun: removed — the first version read as a grey
    // slab, not a shimmer; the sun, the sky band and the sandbanks already carry D4.

    // Gold sandbanks in the bottom corners (land, the third hue family): a yellower
    // gold than the coin gold, so the land reads yellow (45–70°) against the orange sky.
    context.fillStyle = '#EFD23E';
    context.beginPath();
    context.moveTo(0, 720);
    context.lineTo(0, 640);
    context.quadraticCurveTo(90, 620, 190, 668);
    context.quadraticCurveTo(230, 690, 210, 720);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(1280, 720);
    context.lineTo(1280, 646);
    context.quadraticCurveTo(1190, 624, 1096, 672);
    context.quadraticCurveTo(1062, 694, 1080, 720);
    context.closePath();
    context.fill();
    context.fillStyle = '#D9B62A';
    // One path per dot: three arcs in a single path would be joined by straight
    // lines and filled as one bridge — that drew a gold band across the whole
    // bottom of the frame (y ~690) behind the mute text (kritik-L3 P1-2).
    for (const [dotX, dotY, dotR] of [[72, 688, 10], [120, 700, 7], [1210, 692, 9]]) {
      context.beginPath();
      context.arc(dotX, dotY, dotR, 0, TAU);
      context.fill();
    }

    // Wooden dock planks on the left and right edges, with a seam down each plank
    // so they read as boards, not flat brown slabs (kritik-L3 S3, pass polish L4).
    context.fillStyle = '#5A3D24';
    for (let index = 0; index < 4; index += 1) {
      context.fillRect(0, 300 + index * 34, 74, 22);
      context.fillRect(1206, 300 + index * 34, 74, 22);
    }
    context.fillStyle = '#7A5636';
    for (let index = 0; index < 4; index += 1) {
      context.fillRect(0, 300 + index * 34, 74, 4);
      context.fillRect(1206, 300 + index * 34, 74, 4);
    }
    context.fillStyle = '#3A2812';
    for (let index = 0; index < 4; index += 1) {
      const y = 300 + index * 34;
      context.fillRect(24, y, 2, 22);
      context.fillRect(48, y, 2, 22);
      context.fillRect(1230, y, 2, 22);
      context.fillRect(1254, y, 2, 22);
    }

    // Sea texture marks.
    context.strokeStyle = PALETTE.cyan;
    context.lineWidth = 2;
    for (const mark of seaMarks) {
      context.globalAlpha = mark.alpha;
      context.beginPath();
      context.arc(mark.x, mark.y, mark.size, 0.3, 0.3 + mark.arc);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawArenaRing() {
    context.strokeStyle = 'rgba(25, 211, 218, 0.28)';
    context.lineWidth = 2;
    for (const radius of [138, 172, 206, 240]) {
      context.beginPath();
      context.arc(ARENA.x, ARENA.y, radius, 0, TAU);
      context.stroke();
    }
    context.strokeStyle = 'rgba(244, 241, 232, 0.35)';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(ARENA.x, ARENA.y, ARENA.radius, 0, TAU);
    context.stroke();
  }

  // ---- beam, lighthouse, boats ----

  function drawBeam(state) {
    const beam = state.beam;
    const lampX = LIGHTHOUSE.x;
    const lampY = LIGHTHOUSE.lampY;
    const tipX = lampX + Math.cos(beam.angle) * BEAM.length;
    const tipY = lampY + Math.sin(beam.angle) * BEAM.length;
    const spread = BEAM.halfAngle;
    const leftX = lampX + Math.cos(beam.angle - spread) * BEAM.length;
    const leftY = lampY + Math.sin(beam.angle - spread) * BEAM.length;
    const rightX = lampX + Math.cos(beam.angle + spread) * BEAM.length;
    const rightY = lampY + Math.sin(beam.angle + spread) * BEAM.length;

    const glow = context.createRadialGradient(lampX, lampY, 4, lampX, lampY, 130);
    glow.addColorStop(0, 'rgba(25, 211, 218, 0.75)');
    glow.addColorStop(1, 'rgba(25, 211, 218, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(lampX, lampY, 130, 0, TAU);
    context.fill();

    // The cone: a bright outer wash plus a narrower hot core, so the beam reads as
    // the frame's one big light, not a faint tint.
    const cone = context.createLinearGradient(lampX, lampY, tipX, tipY);
    cone.addColorStop(0, 'rgba(25, 211, 218, 0.62)');
    cone.addColorStop(1, 'rgba(25, 211, 218, 0.16)');
    context.fillStyle = cone;
    context.beginPath();
    context.moveTo(lampX, lampY);
    context.lineTo(leftX, leftY);
    context.lineTo(rightX, rightY);
    context.closePath();
    context.fill();
    const coreSpread = spread * 0.45;
    const coreLeftX = lampX + Math.cos(beam.angle - coreSpread) * BEAM.length;
    const coreLeftY = lampY + Math.sin(beam.angle - coreSpread) * BEAM.length;
    const coreRightX = lampX + Math.cos(beam.angle + coreSpread) * BEAM.length;
    const coreRightY = lampY + Math.sin(beam.angle + coreSpread) * BEAM.length;
    const core = context.createLinearGradient(lampX, lampY, tipX, tipY);
    core.addColorStop(0, 'rgba(190, 245, 248, 0.5)');
    core.addColorStop(1, 'rgba(190, 245, 248, 0.08)');
    context.fillStyle = core;
    context.beginPath();
    context.moveTo(lampX, lampY);
    context.lineTo(coreLeftX, coreLeftY);
    context.lineTo(coreRightX, coreRightY);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(25, 211, 218, 0.65)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(lampX, lampY);
    context.lineTo(tipX, tipY);
    context.stroke();
  }

  function drawLighthouse(state) {
    const x = LIGHTHOUSE.x;
    const top = LIGHTHOUSE.topY;
    const base = LIGHTHOUSE.baseY;
    const half = LIGHTHOUSE.halfWidth;

    // Contact shadow under the tower base.
    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.beginPath();
    context.ellipse(x, base + 8, half + 26, 14, 0, 0, TAU);
    context.fill();

    // Tower: cream body, navy bands, gold lamp room, rim light on the beam side.
    context.fillStyle = PALETTE.cream;
    context.beginPath();
    context.moveTo(x - half + 8, top + 34);
    context.lineTo(x - half, base);
    context.lineTo(x + half, base);
    context.lineTo(x + half - 8, top + 34);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.navy;
    context.fillRect(x - half + 4, top + 96, half * 2 - 8, 26);
    context.fillRect(x - half + 2, top + 176, half * 2 - 4, 26);
    context.strokeStyle = PALETTE.navyDeep;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x - half + 8, top + 34);
    context.lineTo(x - half, base);
    context.lineTo(x + half, base);
    context.lineTo(x + half - 8, top + 34);
    context.closePath();
    context.stroke();

    // Rim light: the beam side of the tower glows cyan.
    const beamSide = Math.cos(state.beam.angle) > 0 ? 1 : -1;
    context.fillStyle = 'rgba(25, 211, 218, 0.55)';
    context.fillRect(beamSide > 0 ? x + half - 12 : x - half + 4, top + 40, 8, base - top - 40);

    // Lamp room + lamp glow.
    context.fillStyle = PALETTE.navy;
    context.fillRect(x - 30, top, 60, 34);
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.arc(x, top + 17, 12, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.cream;
    context.beginPath();
    context.arc(x, top + 17, 5, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.coral;
    context.beginPath();
    context.moveTo(x - 34, top);
    context.lineTo(x + 34, top);
    context.lineTo(x + 26, top - 14);
    context.lineTo(x - 26, top - 14);
    context.closePath();
    context.fill();

    // Tower HP is read on the tower itself: a thin gold band that shrinks with damage.
    const hp = state.towerHp / 100;
    context.fillStyle = 'rgba(6, 18, 36, 0.8)';
    context.fillRect(x - half, base - 14, half * 2, 8);
    context.fillStyle = hp > 0.5 ? PALETTE.gold : PALETTE.coral;
    context.fillRect(x - half, base - 14, half * 2 * hp, 8);
  }

  function drawPlayerBoat(state) {
    const player = state.player;
    const heading = player.angle + Math.PI / 2;
    context.save();
    context.translate(player.x, player.y);
    context.rotate(heading);
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) context.globalAlpha = 0.35;

    // Wake.
    context.fillStyle = 'rgba(244, 241, 232, 0.25)';
    context.beginPath();
    context.ellipse(0, 26, 16, 7, 0, 0, TAU);
    context.fill();

    // Hull: cyan trapezoid, gold cabin, cream sail, coral flag — four parts, three materials.
    context.fillStyle = PALETTE.cyan;
    context.beginPath();
    context.moveTo(-20, 12);
    context.lineTo(20, 12);
    context.lineTo(12, -12);
    context.lineTo(-12, -12);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.navyDeep;
    context.lineWidth = 2.5;
    context.stroke();
    context.fillStyle = PALETTE.cyanDim;
    context.beginPath();
    context.moveTo(-20, 12);
    context.lineTo(20, 12);
    context.lineTo(16, 4);
    context.lineTo(-16, 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.gold;
    context.fillRect(-7, -10, 14, 12);
    context.fillStyle = PALETTE.cream;
    context.beginPath();
    context.moveTo(0, -34);
    context.lineTo(13, -8);
    context.lineTo(-13, -8);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.navyDeep;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = PALETTE.coral;
    context.beginPath();
    context.moveTo(0, -34);
    context.lineTo(14, -30);
    context.lineTo(0, -25);
    context.closePath();
    context.fill();
    context.restore();

    // FLASH ring while the flash is live.
    if (player.kilauActive > 0) {
      const pulse = 1 - player.kilauActive / KILAU.activeSeconds;
      context.strokeStyle = `rgba(25, 211, 218, ${0.9 - pulse * 0.5})`;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(player.x, player.y, KILAU.radius * (0.55 + pulse * 0.45), 0, TAU);
      context.stroke();
      context.fillStyle = 'rgba(25, 211, 218, 0.12)';
      context.beginPath();
      context.arc(player.x, player.y, KILAU.radius * (0.55 + pulse * 0.45), 0, TAU);
      context.fill();
    }
  }

  function drawFrozenTint(x, y, radius) {
    context.fillStyle = 'rgba(165, 220, 255, 0.45)';
    context.beginPath();
    context.arc(x, y, radius, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(244, 241, 232, 0.9)';
    context.lineWidth = 2;
    for (let index = 0; index < 3; index += 1) {
      const a = index * 2.1 + 0.5;
      context.beginPath();
      context.moveTo(x + Math.cos(a) * (radius - 6), y + Math.sin(a) * (radius - 6));
      context.lineTo(x + Math.cos(a) * (radius + 4), y + Math.sin(a) * (radius + 4));
      context.stroke();
    }
  }

  function drawGhostShip(ghost) {
    const toTower = Math.atan2(LIGHTHOUSE.baseY - ghost.y, LIGHTHOUSE.x - ghost.x);
    context.save();
    context.translate(ghost.x, ghost.y);

    // A faint ghostly aura so the dark ship separates from the dark sea.
    context.fillStyle = 'rgba(165, 220, 255, 0.1)';
    context.beginPath();
    context.arc(0, 0, GHOST.radius + 14, 0, TAU);
    context.fill();

    context.rotate(toTower + Math.PI / 2);

    context.fillStyle = 'rgba(0, 0, 0, 0.4)';
    context.beginPath();
    context.ellipse(0, 30, 30, 9, 0, 0, TAU);
    context.fill();

    // Mast + sail: a pale ghost-sail held high above the hull, with a visible gap
    // between sail and hull so the two never merge into one triangle. The mast is
    // drawn thick and mid-brown (not near-black) and the sail sits 4 px lower, so
    // sail and hull still read as one ship at small size (kritik-L3 S4, L4).
    context.strokeStyle = '#7A4A28';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(0, -10);
    context.lineTo(0, -62);
    context.stroke();
    context.fillStyle = 'rgba(244, 241, 232, 0.92)';
    context.beginPath();
    context.moveTo(0, -60);
    context.lineTo(17, -26);
    context.lineTo(-17, -26);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.coral;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -60);
    context.lineTo(17, -26);
    context.stroke();
    context.beginPath();
    context.moveTo(0, -60);
    context.lineTo(-17, -26);
    context.stroke();

    // Hull: wide coral trapezoid with a navy outline.
    context.fillStyle = PALETTE.coralDeep;
    context.beginPath();
    context.moveTo(-34, 16);
    context.lineTo(34, 16);
    context.lineTo(22, -12);
    context.lineTo(-22, -12);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.navyDeep;
    context.lineWidth = 2.5;
    context.stroke();
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.arc(-9, -2, 4, 0, TAU);
    context.arc(9, -2, 4, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.cream;
    context.beginPath();
    context.arc(-9, -2, 1.8, 0, TAU);
    context.arc(9, -2, 1.8, 0, TAU);
    context.fill();

    // Hoarded cannonballs on the deck: 1, 2 or 3 glowing coral balls (M8).
    for (let index = 0; index < ghost.shells; index += 1) {
      const bx = (index - (ghost.shells - 1) / 2) * 14;
      context.fillStyle = PALETTE.coral;
      context.beginPath();
      context.arc(bx, 8, 6, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.arc(bx - 2, 6, 2, 0, TAU);
      context.fill();
    }
    // Full load: deck lamp lit + thin smoke.
    if (ghost.shells >= GHOST.maxShells) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.arc(-24, -10, 3.5, 0, TAU);
      context.arc(24, -10, 3.5, 0, TAU);
      context.fill();
      context.fillStyle = 'rgba(244, 241, 232, 0.5)';
      context.beginPath();
      context.arc(-18, -26, 5, 0, TAU);
      context.arc(-12, -34, 7, 0, TAU);
      context.fill();
    }
    context.restore();

    // Dashed coral aim line while the ship is about to fire.
    if (ghost.firing) {
      context.strokeStyle = PALETTE.coral;
      context.lineWidth = 2.5;
      context.setLineDash([8, 7]);
      context.beginPath();
      context.moveTo(ghost.x, ghost.y);
      context.lineTo(LIGHTHOUSE.x, LIGHTHOUSE.baseY - 60);
      context.stroke();
      context.setLineDash([]);
    }
    if (ghost.frozen > 0) drawFrozenTint(ghost.x, ghost.y, GHOST.radius + 6);
  }

  function drawJellyfish(jelly) {
    const pulse = 1 + Math.sin(jelly.pulse) * 0.12;
    context.save();
    context.translate(jelly.x, jelly.y);
    context.scale(pulse, pulse);
    context.strokeStyle = 'rgba(25, 211, 218, 0.8)';
    context.lineWidth = 2;
    for (let index = -2; index <= 2; index += 1) {
      context.beginPath();
      context.moveTo(index * 6, 8);
      context.quadraticCurveTo(index * 8, 22, index * 5, 32 + Math.sin(jelly.pulse + index) * 4);
      context.stroke();
    }
    const dome = context.createLinearGradient(0, -16, 0, 10);
    dome.addColorStop(0, 'rgba(25, 211, 218, 0.95)');
    dome.addColorStop(1, 'rgba(14, 126, 140, 0.85)');
    context.fillStyle = dome;
    context.beginPath();
    context.arc(0, 0, JELLY.radius, Math.PI, 0);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.navyDeep;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = PALETTE.navyDeep;
    context.beginPath();
    context.arc(-6, -4, 2.5, 0, TAU);
    context.arc(6, -4, 2.5, 0, TAU);
    context.fill();
    context.restore();
    if (jelly.frozen > 0) drawFrozenTint(jelly.x, jelly.y, JELLY.radius + 6);
  }

  function drawCoin(coin) {
    const bob = Math.sin(coin.bob) * 2;
    const radius = coin.outer ? COIN.radius + 4 : COIN.radius;
    if (coin.outer) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(coin.x, coin.y + bob, radius + 5, 0, TAU);
      context.stroke();
    }
    const shine = context.createRadialGradient(
      coin.x - 4, coin.y + bob - 4, 1, coin.x, coin.y + bob, radius,
    );
    shine.addColorStop(0, '#FFE9A3');
    shine.addColorStop(0.6, PALETTE.gold);
    shine.addColorStop(1, PALETTE.goldDeep);
    context.fillStyle = shine;
    context.beginPath();
    context.arc(coin.x, coin.y + bob, radius, 0, TAU);
    context.fill();
    context.strokeStyle = PALETTE.goldDeep;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = PALETTE.goldDeep;
    context.font = fontKey(coin.outer ? 17 : 15, true);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(coin.outer ? '3' : '1', coin.x, coin.y + bob + 1);
  }

  function drawShell(shell) {
    context.fillStyle = 'rgba(255, 90, 60, 0.35)';
    context.beginPath();
    context.arc(shell.x - shell.vx * 0.03, shell.y - shell.vy * 0.03, CANNONBALL.radius + 5, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.coral;
    context.beginPath();
    context.arc(shell.x, shell.y, CANNONBALL.radius, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.arc(shell.x - 3, shell.y - 3, 3, 0, TAU);
    context.fill();
    if (shell.frozen > 0) drawFrozenTint(shell.x, shell.y, CANNONBALL.radius + 5);
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.colour;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawField(state) {
    drawBackdrop();
    drawArenaRing();
    drawBeam(state);
    for (const coin of state.coins) if (coin.active) drawCoin(coin);
    for (const jelly of state.jellies) if (jelly.active) drawJellyfish(jelly);
    for (const ghost of state.ghosts) if (ghost.active) drawGhostShip(ghost);
    for (const shell of state.shells) if (shell.active) drawShell(shell);
    drawLighthouse(state);
    drawPlayerBoat(state);
    drawParticles(state);
    // Wave darkness settles over the sea only — the HUD stays bright.
    if (state.darkness > 0) {
      context.fillStyle = `rgba(6, 18, 36, ${state.darkness * 0.55})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  // ---- HUD: seven live systems, framed in the four corners ----

  function drawLivesIcon(x, y, size, alive) {
    context.save();
    context.translate(x, y);
    context.fillStyle = alive ? PALETTE.cyan : 'rgba(159, 184, 204, 0.35)';
    context.beginPath();
    context.moveTo(-size / 2, size * 0.2);
    context.lineTo(size / 2, size * 0.2);
    context.lineTo(size * 0.3, -size * 0.25);
    context.lineTo(-size * 0.3, -size * 0.25);
    context.closePath();
    context.fill();
    context.fillStyle = alive ? PALETTE.cream : 'rgba(159, 184, 204, 0.35)';
    context.beginPath();
    context.moveTo(0, -size * 0.6);
    context.lineTo(size * 0.28, -size * 0.2);
    context.lineTo(-size * 0.28, -size * 0.2);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawHud(state, muted, screen) {
    // Top-left: lives.
    panel(14, 14, 250, 56);
    text('LIVES', 30, 38, 15, PALETTE.muted, 'left', false);
    for (let life = 0; life < LIVES; life += 1) {
      drawLivesIcon(130 + life * 40, 42, 26, life < state.lives);
    }

    // Top-centre: score on the first row, the beam countdown on the second.
    panel(440, 14, 400, 94);
    text('SCORE', 468, 50, 18, PALETTE.gold, 'left', false);
    text(formatScore(state.score), 812, 52, 40, PALETTE.cream, 'right', true);
    context.fillStyle = PALETTE.cyan;
    context.beginPath();
    context.arc(474, 84, 6, 0, TAU);
    context.fill();
    text(`BEAM ${Math.ceil(state.beam.countdown)}s`, 488, 90, 16, PALETTE.cream, 'left', false);
    // "BEAM = SAFE" is the beam's promise while the game runs; on the game-over
    // screen the game is already lost, so the promise is stale and is not shown
    // (kritik-L3-ulang S-baru-2, L4). The countdown "BEAM 0s" stays: it is factual.
    if (screen !== SCREEN_OVER) text('BEAM = SAFE', 812, 90, 14, PALETTE.muted, 'right', false);

    // Top-right: wave, coins, target + progress.
    panel(986, 14, 280, 94);
    text(`WAVE ${state.wave}/${7}`, 1002, 42, 24, PALETTE.cyan, 'left', true);
    text(`COINS ${state.coinsCollected}`, 1250, 42, 24, PALETTE.gold, 'right', true);
    text(`TARGET ${state.coinsTarget} COINS`, 1002, 70, 15, PALETTE.muted, 'left', false);
    bar(1002, 82, 248, 10, state.coinsCollected / state.coinsTarget, PALETTE.gold, 'rgba(159, 184, 204, 0.3)');

    // Bottom-left: orbit speed + lighthouse HP.
    panel(14, 600, 300, 106);
    text(`ORBIT ${state.orbitSpeed.toFixed(1)}×`, 30, 632, 24, PALETTE.cyan, 'left', true);
    text(`LIGHTHOUSE HP ${Math.round(state.towerHp)}%`, 30, 664, 15, PALETTE.muted, 'left', false);
    bar(30, 676, 268, 10, state.towerHp / 100, state.towerHp > 50 ? PALETTE.gold : PALETTE.coral, 'rgba(159, 184, 204, 0.3)');

    // Bottom-right: FLASH cooldown on its own line, combo on the next — never sharing a row.
    panel(966, 600, 300, 106);
    const kilauReady = state.player.kilauCooldown <= 0;
    const kilauLabel = kilauReady ? 'FLASH — READY (SPACE)' : `FLASH ${Math.ceil(state.player.kilauCooldown)}s`;
    const pulse = kilauReady ? 0.75 + Math.sin(state.elapsed * 6) * 0.25 : 1;
    context.globalAlpha = pulse;
    text(kilauLabel, 982, 632, 19, kilauReady ? PALETTE.cyan : PALETTE.muted, 'left', true);
    context.globalAlpha = 1;
    bar(982, 642, 268, 10, 1 - state.player.kilauCooldown / KILAU.cooldownSeconds, PALETTE.cyan, 'rgba(159, 184, 204, 0.3)');
    text(`COMBO ×${Math.max(1, state.combo)}`, 982, 680, 20, PALETTE.gold, 'left', true);
    bar(982, 690, 268, 10, state.combo / COIN.maxCombo, PALETTE.gold, 'rgba(159, 184, 204, 0.3)');

    // Mute state, bottom-centre, on open dark sea between the two bottom panels.
    // Cream, not muted grey: the old muted text sat on the gold band the sand dots
    // drew across this strip (kritik-L3 P1-2); the band is fixed above, and the
    // brighter text reads on the dark sea even if anything crosses behind it.
    text(muted ? 'SOUND: OFF (M)' : 'SOUND: ON (M)', 640, 700, 14, PALETTE.cream, 'center', false);

    // Death feedback: the reason for the last hit, shown two seconds under the score.
    if (state.deathReason && state.elapsed - state.lastHitAt < 2 && state.lives > 0) {
      context.fillStyle = 'rgba(255, 90, 60, 0.92)';
      roundRect(context, 490, 116, 300, 32, 8);
      context.fill();
      text(state.deathReason, 640, 138, 17, PALETTE.cream, 'center', true);
    }
  }

  function drawTitlePlate() {
    context.fillStyle = 'rgba(6, 18, 36, 0.82)';
    roundRect(context, 250, 116, 780, 96, 12);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.stroke();
    displayTitle('MERCUSUAR KOIN', 640, 156, 58);
    text('7 WAVE ORBIT  •  FREEZING BEAM  •  3 LIVES', 640, 196, 18, PALETTE.gold, 'center', true);
  }

  function drawTitleFooter(state, showPress = true) {
    text('← → ORBIT   •   ↑ ↓ RANGE   •   SPACE FLASH   •   R RESTART   •   M SOUND', 640, 596, 17, PALETTE.cream, 'center', false);
    // Blink from the world's clock, so a staged frame is the same every run.
    // The staged cover suppresses this line (showPress false): a cover that says
    // "PRESS SPACE TO START" over a mid-game HUD shows an impossible state.
    const blink = Math.floor(state.elapsed * 2) % 2 === 0;
    if (showPress && blink) text('PRESS SPACE OR CLICK TO START', 640, 628, 20, PALETTE.gold, 'center', true);
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 36 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(6, 18, 36, 0.92)';
    roundRect(context, x, y, width, height, 14);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 52, accent || PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * 36, 21, PALETTE.muted, 'center', false);
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.gold, 'center', true);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on.
      plainCover (only from ?shot=cover) paints pure gameplay: the HUD and the control
      footer, but no title plate and no "PRESS SPACE" line — a titled cover over a
      mid-game HUD is a state that never happens in play (cek-independen loop-back 2). */
  function draw(state, screen, best, muted, plainCover = false) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.navyDeep;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      drawHud(state, muted, screen);
      if (!plainCover) drawTitlePlate();
      drawTitleFooter(state, !plainCover);
      return;
    }
    drawHud(state, muted, screen);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The ghost ships wait. The beam keeps turning.'], 'Press P to continue', PALETTE.cyan);
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `FINAL SCORE  ${formatScore(state.score)}`,
        `WAVE ${state.wave}/7   •   COINS ${state.coinsCollected}   •   BEST COMBO ×${Math.max(1, state.bestCombo)}`,
        `BEST SCORE  ${formatScore(Math.max(best, state.score))}`,
      ];
      if (state.deathReason) lines.push(state.deathReason);
      drawPanel('GAME OVER', lines, 'PRESS R TO PLAY AGAIN', PALETTE.coral);
      // The cause of death, pointed at: an arrow from the panel to the ghost ship.
      const killer = state.ghosts.find((g) => g.active);
      if (killer && state.deathReason) {
        context.strokeStyle = PALETTE.coral;
        context.lineWidth = 3;
        context.setLineDash([10, 8]);
        context.beginPath();
        context.moveTo(640, 548);
        context.lineTo(killer.x, killer.y);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = PALETTE.coral;
        context.beginPath();
        context.arc(killer.x, killer.y, 6, 0, TAU);
        context.fill();
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
