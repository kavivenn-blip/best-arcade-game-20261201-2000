// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
// Palette is the locked five: navy sea, cyan beam and player, coral threat, gold pay-off,
// cream text and tower. A sixth hue family (coral-orange dusk sky) lives only in the
// background horizon band, so the backdrop carries three hue families (D4).

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The circular arena: centre and radius, in logical pixels. The lighthouse stands at its centre.
    The centre sits low so a dusk-sky band stays visible across the top of the frame (D4). */
export const ARENA = { x: 640, y: 390, radius: 270 };

/** The lighthouse tower: centre x, base y, top y and the lamp position the beam sweeps from. */
export const LIGHTHOUSE = { x: 640, baseY: 542, topY: 242, lampY: 254, halfWidth: 44 };

export const PLAYER = {
  radius: 30,
  orbitRadiusMin: 120,
  orbitRadiusMax: 252,
  orbitSpeed: 1.35,
  radiusSpeed: 170,
  invulnerable: 1.5,
};

export const LIVES = 3;
export const WAVES = 7;

/** FLASH (internal code name KILAU), the player's flash (D3-7): a cyan ring that freezes threats and pulls coins. */
export const KILAU = {
  radius: 120,
  activeSeconds: 1.2,
  freezeSeconds: 2,
  cooldownSeconds: 4,
  rechargeInBeam: 2,
};

/** The beam (D3-2): a rotating cone of light; threats it touches freeze, and FLASH recharges faster inside it. */
export const BEAM = {
  halfAngle: 0.26,
  length: 330,
  basePeriod: 9,
  freezeSeconds: 2,
};

export const COIN = {
  radius: 13,
  points: 100,
  outerMultiplier: 3,
  outerRadius: 225,
  comboWindow: 3,
  maxCombo: 8,
};

export const GHOST = {
  radius: 34,
  hoardWaves: 2,
  maxShells: 3,
  fireSpeed: 320,
  orbitSpeed: 0.12,
};

export const JELLY = {
  radius: 18,
  driftSpeed: 26,
  chaseSpeed: 46,
};

export const CANNONBALL = { radius: 9, speed: 320 };

/** Wave table: how many of each threat a wave fields, and how dark the sea gets. */
export const WAVE_TABLE = [
  { ghosts: 1, jellies: 2, target: 12, darkness: 0.0 },
  { ghosts: 1, jellies: 3, target: 20, darkness: 0.06 },
  { ghosts: 2, jellies: 3, target: 40, darkness: 0.12 },
  { ghosts: 2, jellies: 4, target: 55, darkness: 0.18 },
  { ghosts: 3, jellies: 5, target: 70, darkness: 0.24 },
  { ghosts: 3, jellies: 6, target: 85, darkness: 0.3 },
  { ghosts: 4, jellies: 8, target: 100, darkness: 0.36 },
];

export const PALETTE = {
  navy: '#0A1B33',
  navyDeep: '#061224',
  sea: '#0E2547',
  cyan: '#19D3DA',
  cyanDim: '#0E7E8C',
  coral: '#FF5A3C',
  coralDeep: '#B23A24',
  gold: '#FFC93C',
  goldDeep: '#C78F14',
  cream: '#F4F1E8',
  dusk: '#FF7A45',
  duskDeep: '#E8481F',
  sand: '#E8B34B',
  panel: '#0B1E38',
  panelEdge: '#1E4A6B',
  text: '#F4F1E8',
  muted: '#9FB8CC',
};

/** Local OFL faces, loaded from game/fonts/ — no system font is ever used for a title or the HUD.
    The stacks list only the loaded faces (kritik-L3 S2): no generic system-font fallback. */
export const FONT_DISPLAY = '"Noto Sans Display", "Noto Sans"';
export const FONT_TEXT = '"Noto Sans"';

/** Fixed seeds, one per staged shot, so a shot renders the same frame every run. */
export const SHOT_SEEDS = { cover: 20261201, keputusan: 20261202, eskalasi: 20261203, gameover: 20261204 };

/** The numbers the locked shot list promises on screen (konsep.md §8). */
export const SHOT_NUMBERS = {
  cover: { wave: 3, score: 12480, lives: 3, coins: 47, target: 40, beamSeconds: 12, combo: 4, orbit: 2.4, hp: 80 },
  keputusan: { wave: 4, score: 18900, lives: 1, coins: 62, target: 55, beamSeconds: 9, combo: 6, orbit: 1.8, hp: 70 },
  eskalasi: { wave: 6, score: 31200, lives: 2, coins: 88, target: 85, beamSeconds: 6, combo: 7, orbit: 3.1, hp: 55 },
  gameover: { wave: 6, score: 34750, lives: 0, coins: 91, target: 85, beamSeconds: 0, combo: 8, orbit: 0, hp: 40 },
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'mercusuar-koin.best';
