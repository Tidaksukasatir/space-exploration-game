// Boot and the one loop: input is read every frame, the voyage advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between four screens: title, play, paused and over.
// A mouse click sets a waypoint the ship flies itself toward; any thrust key cancels it.
//
// ?seed=N fixes the dealt system. ?shot=start|play|discover|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createVoyage, EVENT_DAMAGE, EVENT_DISCOVER, EVENT_DOCK, EVENT_NULLDRIVE, EVENT_OVER, EVENT_PICKUP, EVENT_REFUEL, EVENT_SCAN, EVENT_WIN, steerToward } from './voyage.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const voyage = createVoyage(createRandom(seed));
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

function runShot(name) {
  const scene = stageShot(name, voyage);
  let painted = 0;
  function paint() {
    renderer.draw(voyage.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.screenToWorld(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    voyage.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart all 7 worlds, bank 150 credits, dock home.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const final = voyage.state.outcome === 'won' ? voyage.state.finalScore : voyage.state.score;
    if (final > best) {
      best = final;
      saveBest(best);
    }
    const outcome = voyage.state.outcome;
    announce(outcome === 'won'
      ? `Survey complete. Final score ${voyage.state.finalScore}.`
      : `Run over. Score ${voyage.state.score}. Best ${best}.`);
  }

  function playEvents(events) {
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_DISCOVER) audio.discover();
    if (events & (EVENT_DOCK | EVENT_REFUEL)) audio.dock();
    if (events & EVENT_DAMAGE) audio.damage();
    if (events & EVENT_WIN) audio.win();
    if (events & EVENT_NULLDRIVE) audio.nullDrive();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & (ACTION_CONFIRM | ACTION_SCAN)) audio.unlock();
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      // The title screen's backdrop drifts: the world idles, nothing scores.
      voyage.step(STEP, { ax: 0, ay: 0, scan: false });
      return;
    }
    const keys = input.thrust();
    let control = { ax: keys.x, ay: keys.y, scan: Boolean(actions & ACTION_SCAN), nullDrive: input.nullDrive() };
    const waypoint = input.getWaypoint();
    if (waypoint && keys.x === 0 && keys.y === 0) {
      const steer = steerToward(voyage.ship, waypoint.x, waypoint.y);
      control = { ax: steer.ax, ay: steer.ay, scan: control.scan, nullDrive: control.nullDrive };
      if (Math.hypot(waypoint.x - voyage.ship.x, waypoint.y - voyage.ship.y) < 30) input.clearWaypoint();
    }
    const events = voyage.step(STEP, control);
    playEvents(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_DISCOVER) announce(`Discovered. ${voyage.state.discoveries} so far.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(voyage.state, screen, best, screen === SCREEN_PLAY ? input.getWaypoint() : null);
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Surveyor. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
