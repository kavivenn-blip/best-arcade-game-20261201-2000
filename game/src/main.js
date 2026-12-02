// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over. Restart (R) is instant:
// the world resets and play resumes on the same frame.
//
// ?seed=N fixes the coin and threat pattern. ?shot=cover|keputusan|eskalasi|gameover (with
// &seed=N) stages that scene instead of running the loop, waits for the local OFL faces,
// paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LIVES, SHOT_SEEDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COIN, EVENT_HIT, EVENT_KILAU, EVENT_OVER, EVENT_WAVE } from './world.js';
import {
  ACTION_CONFIRM, ACTION_KILAU, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam)
  ? seedParam
  : (SHOT_SEEDS[shot] ?? Math.floor(Math.random() * 4294967296));

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Wait for the local OFL faces (or give up after 3 s) so a staged frame never paints in a fallback face. */
function waitForFonts() {
  const faces = [
    document.fonts.load('58px "Noto Sans Display"'),
    document.fonts.load('20px "Noto Sans"'),
    document.fonts.load('700 20px "Noto Sans"'),
  ];
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  return Promise.race([Promise.all(faces).then(() => true), timeout]);
}

async function runShot(name) {
  const scene = stageShot(name, world);
  await waitForFonts();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, audio.isMuted(), scene.cover === true);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let kilauQueued = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.state.started = true;
    accumulator = 0;
    kilauQueued = false;
    screen = SCREEN_PLAY;
    announce(`Playing. ${LIVES} lives.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.over();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    // FLASH is stashed for the next world step; every other action is handled here,
    // so a press is never taken twice or swallowed by the fixed-step loop.
    if (actions & ACTION_KILAU) kilauQueued = true;
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    // Space starts the game too: the title footer promises "PRESS SPACE OR CLICK
    // TO START", and a click fires KILAU+CONFIRM while Space alone only fired
    // KILAU — so Space on the title screen did nothing (kritik-L4 playtest Q-1).
    // startGame() clears kilauQueued, so no stray FLASH fires on the first frame.
    if ((actions & (ACTION_CONFIRM | ACTION_KILAU)) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen's backdrop orbits slowly on its own, so the boat is
      // visible circling the ring instead of parked behind the title plate.
      world.step(STEP, 1, 0, false, true);
      return;
    }
    const kilau = kilauQueued;
    kilauQueued = false;
    const events = world.step(STEP, input.steer(), input.radial(), kilau, false);
    if (events & EVENT_COIN) audio.coin();
    if (events & EVENT_KILAU) audio.kilau();
    if (events & EVENT_WAVE) {
      audio.wave();
      announce(`Wave ${world.state.wave}. Target ${world.state.coinsTarget} coins.`);
    }
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) {
      audio.hit();
      announce(world.state.lives === 1
        ? `Hit. ${world.state.deathReason}. 1 life left.`
        : `Hit. ${world.state.deathReason}. ${world.state.lives} lives left.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting ghosts close in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Mercusuar Koin. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
