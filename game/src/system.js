// The Aurelia system: planets, drifting ore, asteroids, named sites, and the backdrop
// stars and nebulae. Everything is placed from the seed, so one seed always deals the
// same map; the fixed planets keep their names and colours in every game.
import { ASTEROIDS, HOME, NULLG, ORE_NODES, PLANETS, SITES, STAR, WORLD } from './config.js';
import { range } from './random.js';

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build the whole system for one run. */
export function buildSystem(random) {
  const planets = PLANETS.map((def) => ({
    ...def,
    // A little jitter per run keeps the map fresh without moving a world off its turf.
    x: def.x + range(random, -70, 70),
    y: def.y + range(random, -70, 70),
    charted: false,
    landed: false,
    orbitPhase: random() * Math.PI * 2,
  }));

  const sites = SITES.map((def) => ({ ...def, charted: false }));

  const ore = [];
  for (let i = 0; i < ORE_NODES; i += 1) {
    const node = {
      x: range(random, 200, WORLD.width - 200),
      y: range(random, 200, WORLD.height - 200),
      amount: 8 + Math.floor(random() * 8),
      taken: false,
      spin: random() * Math.PI * 2,
    };
    // Keep ore clear of the star and of planets so nothing spawns inside a body.
    if (distance(node.x, node.y, STAR.x, STAR.y) < STAR.scoopRadius + 80) continue;
    if (planets.some((p) => distance(node.x, node.y, p.x, p.y) < p.radius + 90)) continue;
    ore.push(node);
  }

  const asteroids = [];
  for (let i = 0; i < ASTEROIDS; i += 1) {
    const rock = {
      x: range(random, 150, WORLD.width - 150),
      y: range(random, 150, WORLD.height - 150),
      radius: range(random, 14, 30),
      vx: range(random, -14, 14),
      vy: range(random, -14, 14),
      spin: range(random, -0.4, 0.4),
      angle: random() * Math.PI * 2,
    };
    if (distance(rock.x, rock.y, STAR.x, STAR.y) < STAR.scoopRadius + 60) continue;
    if (planets.some((p) => distance(rock.x, rock.y, p.x, p.y) < p.radius + 120)) continue;
    if (distance(rock.x, rock.y, HOME.x, HOME.y) < 260) continue;
    asteroids.push(rock);
  }

  // Null-G wells: anomaly zones that repel the ship. Seeded and clear of the star,
  // of every planet and home, and of each other, so one seed always deals the same
  // wells in open space.
  const zones = [];
  for (let tries = 0; zones.length < NULLG.zones && tries < 200; tries += 1) {
    const zone = {
      x: range(random, 300, WORLD.width - 300),
      y: range(random, 300, WORLD.height - 300),
      radius: NULLG.radius,
      coreRadius: NULLG.coreRadius,
      phase: random() * Math.PI * 2,
    };
    if (distance(zone.x, zone.y, STAR.x, STAR.y) < STAR.scoopRadius + zone.radius + 150) continue;
    if (planets.some((p) => distance(zone.x, zone.y, p.x, p.y) < p.radius + zone.radius + 120)) continue;
    if (distance(zone.x, zone.y, HOME.x, HOME.y) < zone.radius + 260) continue;
    if (zones.some((z) => distance(zone.x, zone.y, z.x, z.y) < zone.radius + z.radius + 200)) continue;
    zones.push(zone);
  }

  // Backdrop stars and nebula blobs, painted once to an offscreen canvas by the renderer.
  const stars = [];
  for (let i = 0; i < 520; i += 1) {
    stars.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      size: range(random, 0.6, 2.2),
      bright: range(random, 0.35, 1),
    });
  }
  const nebulae = [];
  const nebulaColors = ['#40308c', '#10606e', '#8c3058', '#2c4a8c'];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      radius: range(random, 260, 520),
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  return { star: STAR, home: { ...HOME }, planets, sites, ore, asteroids, zones, stars, nebulae };
}
