// Starlight Surveyor's rules and state, with no drawing and no browser in it: the
// ship's thrust and drift, fuel and hull, scanning, docking, ore and credits, the
// discovery log, and what wins or ends the run. step() advances one fixed step and
// returns what happened as bit flags, so the caller can play sounds and announce
// without the voyage knowing about screens or speakers.
import { ECONOMY, NULLG, SCAN, SHIP, STAR, WORLD } from './config.js';
import { buildSystem, distance } from './system.js';

export const EVENT_SCAN = 1;
export const EVENT_PICKUP = 2;
export const EVENT_DISCOVER = 4;
export const EVENT_DOCK = 8;
export const EVENT_DAMAGE = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_REFUEL = 128;
export const EVENT_NULLDRIVE = 256;

/** Desired-velocity steering: returns a thrust vector that flies the ship to a point and stops there. */
export function steerToward(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { ax: 0, ay: 0 };
  const arrive = Math.min(SHIP.maxSpeed, dist * 0.9);
  const wantX = (dx / dist) * arrive;
  const wantY = (dy / dist) * arrive;
  const ax = (wantX - ship.vx) / SHIP.thrust;
  const ay = (wantY - ship.vy) / SHIP.thrust;
  const mag = Math.hypot(ax, ay);
  if (mag <= 1) return { ax, ay };
  return { ax: ax / mag, ay: ay / mag };
}

function clockText(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createVoyage(random) {
  const system = buildSystem(random);
  const ship = {
    x: system.home.x + 190, y: system.home.y + 110,
    vx: 0, vy: 0, angle: -Math.PI / 4,
    fuel: SHIP.fuelMax, hull: SHIP.hullMax, ore: 0, thrusting: false,
  };
  const state = {
    system, ship,
    credits: 0, discoveries: 0, score: 0, elapsed: 0,
    log: [], banner: null, bannerTtl: 0,
    scanCooldown: 0, scanPulse: null, invulnerable: 0,
    docked: null, dockedBody: null, strandedTimer: 0, scooping: false,
    outcome: null, timeBonus: 0, finalScore: 0, undockGrace: 0,
    nullCharge: 100, nullDriveOn: false, nullDriveLock: false, zone: null, inNullCore: false,
  };

  function log(text) {
    state.log.push({ time: clockText(state.elapsed), text });
    if (state.log.length > 40) state.log.shift();
  }

  function announce(text, seconds) {
    state.banner = text;
    state.bannerTtl = seconds ?? 3;
  }

  function reset() {
    const fresh = buildSystem(random);
    state.system = fresh;
    ship.x = fresh.home.x + 190;
    ship.y = fresh.home.y + 110;
    ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 4;
    ship.fuel = SHIP.fuelMax; ship.hull = SHIP.hullMax; ship.ore = 0; ship.thrusting = false;
    state.credits = 0; state.discoveries = 0; state.score = 0; state.elapsed = 0;
    state.log = []; state.banner = null; state.bannerTtl = 0;
    state.scanCooldown = 0; state.scanPulse = null; state.invulnerable = 0;
    state.docked = null; state.dockedBody = null; state.strandedTimer = 0; state.scooping = false;
    state.outcome = null; state.timeBonus = 0; state.finalScore = 0; state.undockGrace = 0;
    state.nullCharge = 100; state.nullDriveOn = false; state.nullDriveLock = false; state.zone = null; state.inNullCore = false;
    log('Launched from Haven Ring. Chart all 7 worlds, bank 150 credits, dock home.');
    log('E scans. Click the map to set a waypoint. Mind your fuel.');
  }

  function chartedCount() {
    return state.system.planets.filter((p) => p.charted).length +
      state.system.sites.filter((s) => s.charted).length;
  }

  function damage(amount, cause) {
    if (state.invulnerable > 0 || state.outcome) return 0;
    ship.hull = Math.max(0, ship.hull - amount);
    state.invulnerable = 1;
    log(`${cause} — hull ${Math.round(ship.hull)}.`);
    if (ship.hull <= 0) {
      state.outcome = 'destroyed';
      state.finalScore = state.score;
      return EVENT_DAMAGE | EVENT_OVER;
    }
    return EVENT_DAMAGE;
  }

  function tryScan() {
    if (state.scanCooldown > 0 || state.outcome) return 0;
    if (ship.fuel < SCAN.cost) {
      log('Scan failed: not enough fuel.');
      state.scanCooldown = 0.5;
      return 0;
    }
    state.scanCooldown = SCAN.cooldown;
    ship.fuel = Math.max(0, ship.fuel - SCAN.cost);
    state.scanPulse = { x: ship.x, y: ship.y, t: 0 };
    let best = null;
    let bestDist = SCAN.range;
    for (const body of [...state.system.planets, ...state.system.sites]) {
      if (body.charted) continue;
      const d = distance(ship.x, ship.y, body.x, body.y) - (body.radius || 0);
      if (d < bestDist) { best = body; bestDist = d; }
    }
    if (!best) {
      log('Scan: nothing uncharted in range.');
      return EVENT_SCAN;
    }
    best.charted = true;
    state.discoveries += 1;
    state.score += ECONOMY.scorePerDiscovery;
    let events = EVENT_SCAN | EVENT_DISCOVER;
    if (best.kind === 'wreck') {
      state.credits += 40;
      log(`Salvaged the Kestrel Wreck: +40 credits.`);
    } else if (best.kind === 'anomaly') {
      if (ship.fuel < 60) {
        ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + 30);
        log('The Hum answers — and refuels you: +30 fuel.');
      } else {
        ship.hull = Math.max(1, ship.hull - 10);
        log('The Hum answers in your own voice. Hull -10.');
        events |= EVENT_DAMAGE;
      }
    }
    log(`Charted ${best.name} — ${best.blurb}`);
    announce(`Discovered: ${best.name}`, 3.5);
    return events;
  }

  function tryDock() {
    const home = state.system.home;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 70) return 0;
    if (distance(ship.x, ship.y, home.x, home.y) < 150) {
      state.docked = 'home';
      state.dockedBody = home;
      ship.vx = 0; ship.vy = 0;
      let events = EVENT_DOCK;
      if (ship.ore > 0) {
        const earned = ship.ore * ECONOMY.orePerCredit;
        state.credits += earned;
        log(`Deposited ${ship.ore} ore at Haven Ring: +${earned} credits (banked ${state.credits}).`);
        ship.ore = 0;
      }
      ship.fuel = SHIP.fuelMax;
      events |= EVENT_REFUEL;
      while (ship.hull < SHIP.hullMax && state.credits >= ECONOMY.repairCost) {
        state.credits -= ECONOMY.repairCost;
        ship.hull = Math.min(SHIP.hullMax, ship.hull + ECONOMY.repairAmount);
      }
      if (ship.hull === SHIP.hullMax) log('Docked at Haven Ring. Fuel full, hull patched.');
      else log('Docked at Haven Ring. Fuel full.');
      return events;
    }
    for (const planet of state.system.planets) {
      if (distance(ship.x, ship.y, planet.x, planet.y) < planet.radius + 46) {
        ship.vx = 0; ship.vy = 0;
        if (planet.fuel) {
          state.docked = 'fuel';
          state.dockedBody = planet;
          ship.fuel = SHIP.fuelMax;
          log(`Docked at ${planet.name} — tanks refuelled from its skies.`);
          return EVENT_DOCK | EVENT_REFUEL;
        }
        state.docked = 'landed';
        state.dockedBody = planet;
        if (!planet.landed) {
          planet.landed = true;
          const gained = Math.min(planet.ore, SHIP.oreCapacity - ship.ore);
          ship.ore += gained;
          log(`Surface survey on ${planet.name}: +${gained} ore.`);
          return EVENT_DOCK | EVENT_PICKUP;
        }
        log(`Landed on ${planet.name}.`);
        return EVENT_DOCK;
      }
    }
    return 0;
  }

  /**
   * One fixed step. `control` is { ax, ay } thrust (-1..1 each), `scan` to fire the
   * scanner, and `nullDrive` to hold the Null Drive. Returns event flags for sounds
   * and announcements.
   */
  function step(dt, control) {
    let events = 0;
    if (state.outcome) {
      if (state.bannerTtl > 0) state.bannerTtl -= dt;
      return events;
    }
    state.elapsed += dt;
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (state.invulnerable > 0) state.invulnerable -= dt;
    if (state.bannerTtl > 0) state.bannerTtl -= dt;
    if (state.scanPulse) {
      state.scanPulse.t += dt;
      if (state.scanPulse.t > SCAN.pulseTime) state.scanPulse = null;
    }

    // Undock the moment the pilot thrusts away; a short grace stops instant re-dock.
    if (state.docked && (control.ax !== 0 || control.ay !== 0)) {
      state.docked = null;
      state.dockedBody = null;
      state.undockGrace = 1.0;
    }
    if (state.undockGrace > 0) state.undockGrace -= dt;

    // Null Drive: hold Q to flip a well's pull. Charge drains while held and refills
    // while off; the drive cuts out at zero charge and stays locked until it has
    // refilled past 25, so it never stutters on the edge. It never runs while docked.
    if (state.nullCharge <= 0) state.nullDriveLock = true;
    else if (state.nullCharge >= 25) state.nullDriveLock = false;
    const driveOn = Boolean(control.nullDrive) && !state.docked && !state.nullDriveLock && state.nullCharge > 0;
    if (driveOn) state.nullCharge = Math.max(0, state.nullCharge - NULLG.drain * dt);
    else state.nullCharge = Math.min(100, state.nullCharge + NULLG.recharge * dt);
    if (driveOn !== state.nullDriveOn) {
      state.nullDriveOn = driveOn;
      events |= EVENT_NULLDRIVE;
    }

    const mag = Math.hypot(control.ax, control.ay);
    ship.thrusting = false;
    if (!state.docked && mag > 0.01 && ship.fuel > 0) {
      const nx = control.ax / Math.max(1, mag);
      const ny = control.ay / Math.max(1, mag);
      const power = Math.min(1, mag);
      const thrust = SHIP.thrust * (driveOn ? NULLG.thrustBoost : 1);
      ship.vx += nx * thrust * power * dt;
      ship.vy += ny * thrust * power * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.thrustFuel * power * dt);
      ship.angle = Math.atan2(ny, nx);
      ship.thrusting = true;
    }

    // Null-G wells: inside one the ship is pushed away from the centre — or pulled
    // toward it with the drive on — and drag drops to zero, so it truly drifts.
    // A live drive siphons fuel from the well's core.
    state.zone = null;
    for (const zone of state.system.zones) {
      const d = distance(ship.x, ship.y, zone.x, zone.y);
      if (d >= zone.radius) continue;
      state.zone = zone;
      const nx = (ship.x - zone.x) / (d || 1);
      const ny = (ship.y - zone.y) / (d || 1);
      const sign = driveOn ? -1 : 1;
      ship.vx += sign * nx * NULLG.repel * dt;
      ship.vy += sign * ny * NULLG.repel * dt;
      if (driveOn && d < zone.coreRadius) {
        ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + NULLG.coreFuel * dt);
        if (!state.inNullCore) {
          state.inNullCore = true;
          log('Null core feeding the drive: +fuel.');
        }
      } else {
        state.inNullCore = false;
      }
      break; // Wells never overlap, so at most one holds the ship.
    }
    if (!state.zone) state.inNullCore = false;
    const drag = Math.exp(-(state.zone ? 0 : SHIP.drag) * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.4; }

    // The star: scoop fuel in its corona, take heat damage for the privilege.
    const starDist = distance(ship.x, ship.y, STAR.x, STAR.y);
    state.scooping = starDist < STAR.scoopRadius && !state.docked;
    if (state.scooping) {
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + STAR.scoopFuel * dt);
      ship.hull -= STAR.heatDamage * dt;
      if (ship.hull <= 0) {
        ship.hull = 0;
        state.outcome = 'destroyed';
        state.finalScore = state.score;
        log('The corona of Aurelia took the ship.');
        return EVENT_DAMAGE | EVENT_OVER;
      }
    }
    // The star itself is solid: bounce off its surface.
    if (starDist < STAR.radius + SHIP.radius) {
      const nx = (ship.x - STAR.x) / starDist;
      const ny = (ship.y - STAR.y) / starDist;
      ship.x = STAR.x + nx * (STAR.radius + SHIP.radius);
      ship.y = STAR.y + ny * (STAR.radius + SHIP.radius);
      const inward = ship.vx * nx + ship.vy * ny;
      if (inward < 0) { ship.vx -= 2 * inward * nx; ship.vy -= 2 * inward * ny; }
    }

    // Planets are solid; a hard hit costs hull.
    for (const planet of state.system.planets) {
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < planet.radius + SHIP.radius) {
        const nx = (ship.x - planet.x) / (d || 1);
        const ny = (ship.y - planet.y) / (d || 1);
        ship.x = planet.x + nx * (planet.radius + SHIP.radius);
        ship.y = planet.y + ny * (planet.radius + SHIP.radius);
        const inward = ship.vx * nx + ship.vy * ny;
        if (inward < 0) {
          if (-inward > 170) events |= damage(8, `Hard impact on ${planet.name}`);
          ship.vx -= 1.6 * inward * nx;
          ship.vy -= 1.6 * inward * ny;
        }
      }
    }

    // Asteroids drift and hurt.
    for (const rock of state.system.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < 60 || rock.x > WORLD.width - 60) rock.vx *= -1;
      if (rock.y < 60 || rock.y > WORLD.height - 60) rock.vy *= -1;
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius && !state.docked) {
        const nx = (ship.x - rock.x) / (d || 1);
        const ny = (ship.y - rock.y) / (d || 1);
        ship.x = rock.x + nx * (rock.radius + SHIP.radius);
        ship.y = rock.y + ny * (rock.radius + SHIP.radius);
        ship.vx = nx * 160;
        ship.vy = ny * 160;
        rock.vx = -nx * 40;
        rock.vy = -ny * 40;
        events |= damage(12, 'Asteroid strike');
      }
    }

    // Ore nodes: fly over one to scoop it.
    for (const node of state.system.ore) {
      if (node.taken) continue;
      if (distance(ship.x, ship.y, node.x, node.y) < 42) {
        node.taken = true;
        const gained = Math.min(node.amount, SHIP.oreCapacity - ship.ore);
        ship.ore += gained;
        log(`Ore scooped: +${gained} (hold ${ship.ore}/${SHIP.oreCapacity}).`);
        events |= EVENT_PICKUP;
      }
    }

    if (control.scan) events |= tryScan();
    if (!state.docked && state.undockGrace <= 0) events |= tryDock();
    if (state.outcome) return events;

    // Stranded: no fuel, barely moving, nowhere to dock.
    if (ship.fuel <= 0 && !state.docked && Math.hypot(ship.vx, ship.vy) < 8) {
      state.strandedTimer += dt;
      if (state.strandedTimer > 2.5) {
        state.outcome = 'stranded';
        state.finalScore = state.score;
        log('Fuel gone, drifting dark. The survey ends here.');
        return events | EVENT_OVER;
      }
    } else {
      state.strandedTimer = 0;
    }

    // The win: every world charted, 150 credits banked, docked at home.
    state.score = state.credits * ECONOMY.scorePerCredit + state.discoveries * ECONOMY.scorePerDiscovery + ship.ore;
    if (!state.outcome && state.docked === 'home' &&
      state.system.planets.every((p) => p.charted) &&
      state.credits >= ECONOMY.winCredits) {
      state.outcome = 'won';
      state.timeBonus = Math.max(0, 900 - Math.floor(state.elapsed));
      state.finalScore = state.score + state.timeBonus;
      log(`Survey complete in ${clockText(state.elapsed)}. Final score ${state.finalScore}.`);
      return events | EVENT_WIN | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, ship, reset, step, chartedCount, log, announce };
}
