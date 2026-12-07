// Starlight Surveyor — every tuning number and colour in one place.
// The star map is a fixed 3600x2400 world; the camera follows the ship, so no rule
// below depends on the screen size. All art is drawn in code: no image files.
export const WORLD = { width: 3600, height: 2400 };

// The star at the middle of the map. Flying close scoops fuel from its corona but
// cooks the hull: the risk/reward heart of route planning.
export const STAR = { x: 1800, y: 1200, radius: 150, scoopRadius: 340, scoopFuel: 7, heatDamage: 2.5 };

export const SHIP = {
  radius: 14,
  thrust: 300,
  maxSpeed: 430,
  drag: 0.25,
  fuelMax: 100,
  thrustFuel: 5.5,
  hullMax: 100,
  oreCapacity: 220,
};

export const SCAN = { range: 560, cost: 4, cooldown: 2.0, pulseTime: 1.2 };

// Anti-gravity: Null-G wells are anomaly zones that push the ship away from their
// centre, and inside one the ship truly drifts — no drag. The ship's Null Drive
// (hold Q) flips the pull, so a well drags the ship toward its core instead, and a
// live drive siphons fuel from the core. The drive runs on charge: it drains while
// held and refills while off.
export const NULLG = {
  zones: 3,
  radius: 230,
  coreRadius: 80,
  repel: 220, // acceleration pushing the ship away from a well's centre
  thrustBoost: 1.5, // thrust multiplier while the Null Drive is on
  drain: 30, // drive charge drained per second while held
  recharge: 14, // drive charge refilled per second while off
  coreFuel: 5, // fuel siphoned per second from a core with the drive on
};

export const ECONOMY = {
  orePerCredit: 2, // 1 ore banks as 2 credits at Haven Ring
  repairCost: 10, // credits per 30 hull at Haven Ring
  repairAmount: 30,
  winCredits: 150, // credits banked to finish the survey
  scorePerDiscovery: 50,
  scorePerCredit: 10,
};

// The seven worlds of the Aurelia system. Each has its own colour, size, surface ore
// bonus on a first landing, and a line of flavour the log quotes when charted.
// `fuel: true` marks the gas giants where a dock refuels the ship for free.
export const PLANETS = [
  { name: 'Vireo', color: '#7ec850', ring: false, radius: 58, x: 980, y: 640, ore: 24, blurb: 'Terraced green valleys under a thin sky.' },
  { name: 'Kethra', color: '#e07840', ring: false, radius: 74, x: 2650, y: 560, ore: 30, blurb: 'Rust deserts. Old riverbeds, no water.' },
  { name: 'Solmar', color: '#f2c94c', ring: true, radius: 88, x: 3050, y: 1650, ore: 18, blurb: 'A banded gas giant; its moons glitter with ice.', fuel: true },
  { name: 'Nyx', color: '#8b7cf2', ring: false, radius: 52, x: 700, y: 1780, ore: 34, blurb: 'Twilight world, always half in shadow.' },
  { name: 'Boreas', color: '#bfe8ff', ring: false, radius: 64, x: 2050, y: 1980, ore: 26, blurb: 'Frozen seas. Something glints under the ice.' },
  { name: 'Thess', color: '#e05a7a', ring: true, radius: 80, x: 1500, y: 330, ore: 20, blurb: 'Rose clouds over a crushing deep.', fuel: true },
  { name: 'Ostro', color: '#c9a06a', ring: false, radius: 60, x: 3100, y: 1080, ore: 28, blurb: 'Cratered rock, rich in heavy metals.' },
];

export const HOME = { name: 'Haven Ring', x: 1150, y: 1150, radius: 46, dockRadius: 110 };

// Named sites worth a detour: a wreck to salvage, a monolith to log, an anomaly that
// answers back. Scanning one writes its story into the log.
export const SITES = [
  { name: 'Kestrel Wreck', kind: 'wreck', x: 2350, y: 900, radius: 26, blurb: 'A surveyor lost in 2148. Her cargo is still aboard: +40 credits.' },
  { name: 'The Hum', kind: 'anomaly', x: 1600, y: 1900, radius: 34, blurb: 'A signal with no source. It answers in your own voice.' },
  { name: 'First Monolith', kind: 'monolith', x: 2900, y: 2100, radius: 30, blurb: 'Older than the system. It counts your visits.' },
];

export const ORE_NODES = 26;
export const ASTEROIDS = 22;

export const PALETTE = {
  backdrop: '#05070f',
  nebulaA: 'rgba(64, 48, 140, 0.20)',
  nebulaB: 'rgba(16, 96, 110, 0.16)',
  nebulaC: 'rgba(140, 48, 88, 0.14)',
  panel: 'rgba(10, 16, 30, 0.82)',
  panelBorder: '#2a3a5c',
  text: '#e8eefc',
  muted: '#93a3c4',
  accent: '#ffd76a',
  fuel: '#58d68d',
  hull: '#ff8a6a',
  ore: '#7ec8f2',
  credit: '#ffd76a',
  ship: '#f4f6ff',
  flame: '#ffb347',
  waypoint: '#7ec8f2',
  nullg: '#b678f2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-surveyor.best';

/** Fixed step: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;
