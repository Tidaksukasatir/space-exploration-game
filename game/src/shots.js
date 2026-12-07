// The screenshot scenes behind ?shot=start|play|discover|end. Each one plays the real
// rules forward from a fresh world, steered by an autopilot that flies to the nearest
// uncharted world, scans it, scoops ore, refuels when the gauge runs low, and docks
// home to bank credits — so every frame is what a real game looks like, and the same
// seed always gives the same frame.
import { SCAN, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN, steerToward } from './voyage.js';
import { distance } from './system.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Distance from a point to the segment a-b. */
function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** A point to fly to that keeps the leg clear of the star's corona. */
function clearOfStar(ship, tx, ty, star) {
  if (segmentDistance(star.x, star.y, ship.x, ship.y, tx, ty) > 430) return { x: tx, y: ty };
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const len = Math.hypot(dx, dy) || 1;
  // Step sideways from the star: pick the side the target lies on.
  const side = (tx - star.x) * (-dy / len) - (ty - star.y) * (dx / len) >= 0 ? 1 : -1;
  return { x: star.x + side * (-dy / len) * 480, y: star.y + side * (dx / len) * 480 };
}

function nearestUncharted(state) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.system.planets) {
    if (planet.charted) continue;
    const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
    if (d < bestDist) { best = planet; bestDist = d; }
  }
  return best;
}

function nearestOre(state) {
  let best = null;
  let bestDist = Infinity;
  for (const node of state.system.ore) {
    if (node.taken) continue;
    const d = distance(state.ship.x, state.ship.y, node.x, node.y);
    if (d < bestDist) { best = node; bestDist = d; }
  }
  return best;
}

function nearestRefuel(state) {
  const { ship, system } = state;
  let best = { x: system.home.x, y: system.home.y, dist: distance(ship.x, ship.y, system.home.x, system.home.y) };
  for (const planet of system.planets) {
    if (!planet.fuel) continue;
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    if (d < best.dist) best = { x: planet.x, y: planet.y, dist: d };
  }
  return best;
}

/** One autopilot decision: where to fly and whether to scan. */
export function autopilot(voyage) {
  const { state, ship } = voyage;
  const control = { ax: 0, ay: 0, scan: false };
  if (state.outcome) return control;

  // Docked and the job is not done: thrust away toward the next objective. (Docked
  // at home with the win already banked never reaches here: the run is over.)
  if (state.docked) {
    const planet = nearestUncharted(state);
    if (planet) return { ...steerToward(ship, planet.x, planet.y), scan: false };
    const node = nearestOre(state);
    if (node && ship.ore < 80) return { ...steerToward(ship, node.x, node.y), scan: false };
    const home = state.system.home;
    return { ...steerToward(ship, home.x, home.y), scan: false };
  }

  // Low fuel: go refuel before anything else.
  if (ship.fuel < 40) {
    const stop = nearestRefuel(state);
    const aim = clearOfStar(ship, stop.x, stop.y, state.system.star);
    return { ...steerToward(ship, aim.x, aim.y), scan: false };
  }

  const planet = nearestUncharted(state);
  if (planet) {
    const d = distance(ship.x, ship.y, planet.x, planet.y) - planet.radius;
    if (d < SCAN.range - 60) {
      control.scan = true;
      // Hold station while the scan runs.
      return { ...steerToward(ship, ship.x, ship.y), scan: true };
    }
    const aim = clearOfStar(ship, planet.x, planet.y, state.system.star);
    return { ...steerToward(ship, aim.x, aim.y), scan: false };
  }

  // All worlds charted: scoop ore until the hold can bank the win, then go home.
  const needOre = Math.max(0, Math.ceil((150 - state.credits) / 2));
  if (ship.ore < needOre) {
    const node = nearestOre(state);
    if (node) {
      const aim = clearOfStar(ship, node.x, node.y, state.system.star);
      return { ...steerToward(ship, aim.x, aim.y), scan: false };
    }
  }
  const home = state.system.home;
  const aim = clearOfStar(ship, home.x, home.y, state.system.star);
  return { ...steerToward(ship, aim.x, aim.y), scan: false };
}

const START_SECONDS = 4;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 900;

/**
 * Set `voyage` to the named scene (start, play, discover or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, voyage) {
  voyage.reset();
  if (name !== 'play' && name !== 'discover' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) voyage.step(STEP, { ax: 0, ay: 0, scan: false });
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'discover') {
    const before = voyage.state.discoveries;
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      voyage.step(STEP, autopilot(voyage));
      if (voyage.state.discoveries > before) break;
      if (voyage.state.outcome) break;
    }
    // Let the discovery banner and the scan pulse bloom for a couple of seconds.
    for (let i = 0; i < 2 / STEP; i += 1) {
      voyage.step(STEP, { ax: 0, ay: 0, scan: false });
      if (voyage.state.outcome) break;
    }
    return { screen: voyage.state.outcome ? SCREEN_OVER : SCREEN_PLAY, best: voyage.state.score };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = voyage.step(STEP, autopilot(voyage));
    if (events & EVENT_OVER) break;
  }
  const over = voyage.state.outcome !== null;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: voyage.state.score };
}
