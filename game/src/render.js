// Drawing only: the voyage's state and the current screen in, pixels out. The camera
// follows the ship across the 3600x2400 map; the HUD, log and minimap are drawn in
// screen space on top. All art is canvas shapes and gradients: no image files.
import { ECONOMY, FONT, NULLG, PALETTE, SHIP, STAR, WORLD } from './config.js';
import { distance } from './system.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MINIMAP = { width: 230, height: 154, margin: 16 };

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const camera = { x: 0, y: 0 };
  let viewW = 1280;
  let viewH = 720;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * ratio);
    canvas.height = Math.round(viewH * ratio);
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: camera.x + (clientX - rect.left), y: camera.y + (clientY - rect.top) };
  }

  function updateCamera(ship) {
    camera.x = Math.max(0, Math.min(WORLD.width - viewW, ship.x - viewW / 2));
    camera.y = Math.max(0, Math.min(WORLD.height - viewH, ship.y - viewH / 2));
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = `${weight ?? 400} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, frac, color, label) {
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.strokeRect(x + 0.5, y + 0.5, w, h);
    text(label, x, y - 5, 12, PALETTE.muted, 'left', 600);
  }

  function drawBackdrop(system) {
    // No fill here: drawWorld paints the backdrop in screen space before translating,
    // so the whole visible screen is covered whatever the camera does.
    const x0 = camera.x - 100;
    const y0 = camera.y - 100;
    const x1 = camera.x + viewW + 100;
    const y1 = camera.y + viewH + 100;
    for (const neb of system.nebulae) {
      if (neb.x + neb.radius < x0 || neb.x - neb.radius > x1 || neb.y + neb.radius < y0 || neb.y - neb.radius > y1) continue;
      const g = context.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.radius);
      g.addColorStop(0, neb.color + '33');
      g.addColorStop(1, neb.color + '00');
      context.fillStyle = g;
      context.fillRect(neb.x - neb.radius, neb.y - neb.radius, neb.radius * 2, neb.radius * 2);
    }
    context.fillStyle = '#ffffff';
    for (const s of system.stars) {
      if (s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) continue;
      context.globalAlpha = s.bright;
      context.fillRect(s.x, s.y, s.size, s.size);
    }
    context.globalAlpha = 1;
  }

  function drawStar() {
    const g = context.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.radius * 2.6);
    g.addColorStop(0, 'rgba(255, 214, 110, 0.85)');
    g.addColorStop(0.35, 'rgba(255, 170, 60, 0.28)');
    g.addColorStop(1, 'rgba(255, 170, 60, 0)');
    context.fillStyle = g;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius * 2.6, 0, Math.PI * 2);
    context.fill();
    const core = context.createRadialGradient(STAR.x - 30, STAR.y - 30, 10, STAR.x, STAR.y, STAR.radius);
    core.addColorStop(0, '#fff6d8');
    core.addColorStop(0.6, '#ffd76a');
    core.addColorStop(1, '#ff9a3d');
    context.fillStyle = core;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255, 214, 110, 0.35)';
    context.setLineDash([6, 10]);
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.scoopRadius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    text('AURELIA', STAR.x, STAR.y + STAR.radius + 22, 13, PALETTE.muted, 'center', 600);
  }

  function drawZone(zone, elapsed, driveOn) {
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2 + zone.phase);
    const g = context.createRadialGradient(zone.x, zone.y, 0, zone.x, zone.y, zone.radius);
    g.addColorStop(0, 'rgba(182, 120, 242, 0.16)');
    g.addColorStop(0.7, 'rgba(182, 120, 242, 0.07)');
    g.addColorStop(1, 'rgba(182, 120, 242, 0)');
    context.fillStyle = g;
    context.beginPath();
    context.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = `rgba(182, 120, 242, ${0.45 + pulse * 0.4})`;
    context.setLineDash([10, 8]);
    context.lineWidth = 2;
    context.beginPath();
    context.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.lineWidth = 1;
    // The core: the well's heart, where a live drive siphons fuel.
    context.fillStyle = `rgba(216, 180, 254, ${0.5 + pulse * 0.4})`;
    context.beginPath();
    context.arc(zone.x, zone.y, zone.coreRadius * 0.28, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(216, 180, 254, 0.5)';
    context.beginPath();
    context.arc(zone.x, zone.y, zone.coreRadius, 0, Math.PI * 2);
    context.stroke();
    text('NULL-G WELL', zone.x, zone.y - zone.radius - 10, 12, PALETTE.nullg, 'center', 700);
    text(driveOn ? 'DRIVE ON — PULLS IN' : 'REPELS', zone.x, zone.y + zone.radius + 18, 11, PALETTE.nullg, 'center', 600);
  }

  function drawPlanet(planet) {
    const g = context.createRadialGradient(
      planet.x - planet.radius * 0.35, planet.y - planet.radius * 0.35, planet.radius * 0.1,
      planet.x, planet.y, planet.radius,
    );
    g.addColorStop(0, shade(planet.color, 1.35));
    g.addColorStop(0.55, planet.color);
    g.addColorStop(1, shade(planet.color, 0.45));
    context.fillStyle = g;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    context.fill();
    if (planet.ring) {
      context.strokeStyle = 'rgba(232, 238, 252, 0.5)';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(planet.x, planet.y, planet.radius * 1.7, planet.radius * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
      context.lineWidth = 1;
    }
    text(planet.name.toUpperCase(), planet.x, planet.y - planet.radius - 10, 13, PALETTE.text, 'center', 700);
    text(
      planet.charted ? 'CHARTED' : 'UNCHARTED',
      planet.x, planet.y + planet.radius + 20, 11,
      planet.charted ? PALETTE.fuel : PALETTE.accent, 'center', 600,
    );
    if (planet.fuel) text('REFUEL HERE', planet.x, planet.y + planet.radius + 36, 11, PALETTE.fuel, 'center', 600);
  }

  function drawHome(home) {
    context.strokeStyle = '#9fe8c0';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(home.x, home.y, home.radius, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(home.x, home.y, home.radius * 0.55, 0, Math.PI * 2);
    context.stroke();
    context.lineWidth = 1;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      context.beginPath();
      context.moveTo(home.x + Math.cos(a) * home.radius * 0.55, home.y + Math.sin(a) * home.radius * 0.55);
      context.lineTo(home.x + Math.cos(a) * home.radius, home.y + Math.sin(a) * home.radius);
      context.stroke();
    }
    text('HAVEN RING', home.x, home.y - home.radius - 10, 13, '#9fe8c0', 'center', 700);
    text('HOME · DOCK', home.x, home.y + home.radius + 20, 11, PALETTE.muted, 'center', 600);
  }

  function drawSite(site, elapsed) {
    const pulse = 0.6 + 0.4 * Math.sin(elapsed * 2.4);
    if (site.kind === 'wreck') {
      context.save();
      context.translate(site.x, site.y);
      context.rotate(0.5);
      context.fillStyle = '#8a94a8';
      context.fillRect(-16, -6, 32, 12);
      context.fillStyle = '#5a6374';
      context.fillRect(8, -10, 14, 8);
      context.restore();
    } else if (site.kind === 'anomaly') {
      context.strokeStyle = `rgba(139, 124, 242, ${pulse})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#b9aefc';
      context.beginPath();
      context.arc(site.x, site.y, 6, 0, Math.PI * 2);
      context.fill();
      context.lineWidth = 1;
    } else {
      context.fillStyle = '#14161f';
      context.strokeStyle = '#b9aefc';
      context.fillRect(site.x - 9, site.y - 22, 18, 44);
      context.strokeRect(site.x - 9, site.y - 22, 18, 44);
    }
    text(site.name.toUpperCase(), site.x, site.y - site.radius - 10, 12, PALETTE.text, 'center', 700);
    text(site.charted ? 'CHARTED' : 'UNCHARTED', site.x, site.y + site.radius + 18, 11,
      site.charted ? PALETTE.fuel : PALETTE.accent, 'center', 600);
  }

  function drawOre(node) {
    context.save();
    context.translate(node.x, node.y);
    context.rotate(node.spin);
    context.fillStyle = '#7ec8f2';
    context.beginPath();
    context.moveTo(0, -11); context.lineTo(8, 0); context.lineTo(0, 11); context.lineTo(-8, 0);
    context.closePath();
    context.fill();
    context.fillStyle = '#d8f0ff';
    context.beginPath();
    context.moveTo(0, -11); context.lineTo(8, 0); context.lineTo(0, 0); context.lineTo(-8, 0);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawRock(rock) {
    context.fillStyle = '#6d6a63';
    context.beginPath();
    context.arc(rock.x, rock.y, rock.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#4a473f';
    const c = Math.cos(rock.angle);
    const s = Math.sin(rock.angle);
    context.beginPath();
    context.arc(rock.x + c * rock.radius * 0.4, rock.y + s * rock.radius * 0.4, rock.radius * 0.28, 0, Math.PI * 2);
    context.arc(rock.x - s * rock.radius * 0.3, rock.y + c * rock.radius * 0.3, rock.radius * 0.2, 0, Math.PI * 2);
    context.fill();
  }

  function drawShip(ship, state) {
    const blink = state.invulnerable > 0 && Math.floor(state.elapsed * 12) % 2 === 0;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting && !blink) {
      const flick = 14 + Math.sin(state.elapsed * 42) * 6;
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(-12, 7); context.lineTo(-12 - flick, 0); context.lineTo(-12, -7);
      context.closePath();
      context.fill();
    }
    context.globalAlpha = blink ? 0.35 : 1;
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(18, 0); context.lineTo(-12, 11); context.lineTo(-6, 0); context.lineTo(-12, -11);
    context.closePath();
    context.fill();
    context.strokeStyle = '#7ec8f2';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#1b2b4a';
    context.beginPath();
    context.arc(4, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.globalAlpha = 1;
  }

  function drawWorld(state, waypoint) {
    const { system, ship } = state;
    // Paint the backdrop in screen space first: the camera moves, so a fill in
    // world coordinates would leave the previous frame's pixels showing through.
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, viewW, viewH);
    context.save();
    context.translate(-camera.x, -camera.y);
    drawBackdrop(system);
    drawStar();
    for (const zone of system.zones) drawZone(zone, state.elapsed, state.nullDriveOn);
    for (const planet of system.planets) drawPlanet(planet);
    drawHome(system.home);
    for (const site of system.sites) drawSite(site, state.elapsed);
    for (const node of system.ore) if (!node.taken) drawOre(node);
    for (const rock of system.asteroids) drawRock(rock);
    if (waypoint) {
      context.strokeStyle = PALETTE.waypoint;
      context.setLineDash([8, 8]);
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(waypoint.x, waypoint.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = PALETTE.waypoint;
      context.beginPath();
      context.arc(waypoint.x, waypoint.y, 10, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(waypoint.x - 16, waypoint.y); context.lineTo(waypoint.x + 16, waypoint.y);
      context.moveTo(waypoint.x, waypoint.y - 16); context.lineTo(waypoint.x, waypoint.y + 16);
      context.stroke();
    }
    if (state.scanPulse) {
      const f = state.scanPulse.t / 1.2;
      context.strokeStyle = `rgba(126, 200, 242, ${1 - f})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(state.scanPulse.x, state.scanPulse.y, 30 + f * 560, 0, Math.PI * 2);
      context.stroke();
      context.lineWidth = 1;
    }
    drawShip(ship, state);
    // Inside a well, a short line shows which way the anti-gravity pushes the ship.
    if (state.zone) {
      const dx = ship.x - state.zone.x;
      const dy = ship.y - state.zone.y;
      const len = Math.hypot(dx, dy) || 1;
      const dir = state.nullDriveOn ? -1 : 1;
      context.strokeStyle = 'rgba(182, 120, 242, 0.85)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(ship.x + dir * (dx / len) * 56, ship.y + dir * (dy / len) * 56);
      context.stroke();
      context.lineWidth = 1;
    }
    context.restore();
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelBorder;
    context.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function drawHud(state, best) {
    const { ship } = state;
    const charted = state.system.planets.filter((p) => p.charted).length;
    panel(14, 14, 250, 168);
    bar(28, 40, 180, 10, ship.fuel / SHIP.fuelMax, PALETTE.fuel, 'FUEL');
    bar(28, 68, 180, 10, ship.hull / SHIP.hullMax, PALETTE.hull, 'HULL');
    bar(28, 96, 180, 10, state.nullCharge / 100, PALETTE.nullg, state.nullDriveOn ? 'NULL DRIVE — ON' : 'NULL DRIVE (Q)');
    text(`ORE  ${ship.ore}/${SHIP.oreCapacity}`, 28, 124, 15, PALETTE.ore, 'left', 700);
    text(`CREDITS  ${state.credits}`, 28, 146, 15, PALETTE.credit, 'left', 700);
    text(`SCORE ${state.score}   BEST ${best}`, 28, 164, 12, PALETTE.muted, 'left', 600);

    panel(viewW - 264, 14, 250, 108);
    text('SURVEY OBJECTIVE', viewW - 250, 36, 13, PALETTE.text, 'left', 700);
    text(`${charted ? '✓' : '·'}  Chart worlds  ${charted}/7`, viewW - 250, 60, 14, charted === 7 ? PALETTE.fuel : PALETTE.text);
    text(`${state.credits >= ECONOMY.winCredits ? '✓' : '·'}  Bank ${ECONOMY.winCredits} credits  (${state.credits})`, viewW - 250, 82, 14, state.credits >= ECONOMY.winCredits ? PALETTE.fuel : PALETTE.text);
    const dockedHome = state.docked === 'home';
    text(`${dockedHome ? '✓' : '·'}  Dock at Haven Ring`, viewW - 250, 104, 14, dockedHome ? PALETTE.fuel : PALETTE.text);
    const mins = String(Math.floor(state.elapsed / 60)).padStart(2, '0');
    const secs = String(Math.floor(state.elapsed % 60)).padStart(2, '0');
    text(`T+${mins}:${secs}`, viewW - 250, 122, 12, PALETTE.muted, 'left', 600);

    // Discovery log, bottom-left: the record of what was found.
    const entries = state.log.slice(-5);
    const logH = 30 + entries.length * 19;
    panel(14, viewH - 14 - logH, 480, logH);
    text("DISCOVERY LOG", 28, viewH - 14 - logH + 20, 12, PALETTE.muted, 'left', 700);
    entries.forEach((entry, i) => {
      text(`${entry.time}  ${entry.text}`, 28, viewH - 14 - logH + 42 + i * 19, 13, PALETTE.text);
    });

    drawMinimap(state);

    if (state.banner && state.bannerTtl > 0) {
      context.globalAlpha = Math.min(1, state.bannerTtl);
      text(state.banner, viewW / 2, 92, 30, PALETTE.accent, 'center', 800);
      context.globalAlpha = 1;
    }
    if (ship.fuel < 20 && !state.docked) {
      const flash = Math.floor(state.elapsed * 3) % 2 === 0;
      if (flash) text('LOW FUEL - dock or scoop near the star', viewW / 2, 130, 16, '#ff8a6a', 'center', 700);
    }
    if (state.scooping) text('SOLAR SCOOP +fuel −hull', viewW / 2, 130, 15, '#ffd76a', 'center', 700);
    if (state.zone) {
      text(state.nullDriveOn ? 'NULL-G FIELD — drive on, pull reversed' : 'NULL-G FIELD — repelled, no drag', viewW / 2, 152, 15, PALETTE.nullg, 'center', 700);
    }
    if (state.docked) {
      const where = state.docked === 'home' ? 'HAVEN RING' : state.docked === 'fuel' ? state.dockedBody.name : state.dockedBody.name;
      text(`DOCKED — ${where} · thrust to undock`, viewW / 2, viewH - 24, 15, PALETTE.fuel, 'center', 700);
    } else {
      const near = nearestDock(state);
      if (near) {
        const speed = Math.hypot(ship.vx, ship.vy);
        const hint = speed > 70 ? 'SLOW DOWN TO DOCK' : near.dist > 150 ? 'FLY CLOSER TO DOCK' : 'DOCKING…';
        text(hint, viewW / 2, viewH - 24, 15, PALETTE.accent, 'center', 700);
      }
    }
  }

  function nearestDock(state) {
    const { ship, system } = state;
    const homeDist = distance(ship.x, ship.y, system.home.x, system.home.y);
    if (homeDist < 220) return { body: system.home, dist: homeDist };
    for (const planet of system.planets) {
      const d = distance(ship.x, ship.y, planet.x, planet.y);
      if (d < planet.radius + 130) return { body: planet, dist: d };
    }
    return null;
  }

  function drawMinimap(state) {
    const x = viewW - MINIMAP.margin - MINIMAP.width;
    const y = viewH - MINIMAP.margin - MINIMAP.height;
    const sx = MINIMAP.width / WORLD.width;
    const sy = MINIMAP.height / WORLD.height;
    panel(x - 8, y - 8, MINIMAP.width + 16, MINIMAP.height + 16);
    context.fillStyle = '#0a1020';
    context.fillRect(x, y, MINIMAP.width, MINIMAP.height);
    const dot = (wx, wy, color, r) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(x + wx * sx, y + wy * sy, r, 0, Math.PI * 2);
      context.fill();
    };
    dot(STAR.x, STAR.y, '#ffd76a', 4);
    for (const planet of state.system.planets) {
      dot(planet.x, planet.y, planet.charted ? planet.color : '#5a6a8c', planet.charted ? 3.5 : 2.5);
    }
    for (const site of state.system.sites) dot(site.x, site.y, site.charted ? '#b9aefc' : '#5a6a8c', 2.5);
    for (const zone of state.system.zones) {
      context.strokeStyle = PALETTE.nullg;
      context.beginPath();
      context.arc(x + zone.x * sx, y + zone.y * sy, 4, 0, Math.PI * 2);
      context.stroke();
    }
    dot(state.system.home.x, state.system.home.y, '#9fe8c0', 3.5);
    context.strokeStyle = 'rgba(232,238,252,0.5)';
    context.strokeRect(x + camera.x * sx, y + camera.y * sy, viewW * sx, viewH * sy);
    const ship = state.ship;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(x + ship.x * sx, y + ship.y * sy, 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function overlay(title, lines, prompt, color) {
    context.fillStyle = 'rgba(4, 6, 14, 0.72)';
    context.fillRect(0, 0, viewW, viewH);
    text(title, viewW / 2, viewH / 2 - 110, 56, color ?? PALETTE.text, 'center', 800);
    lines.forEach((line, i) => {
      text(line, viewW / 2, viewH / 2 - 48 + i * 28, 17, PALETTE.text, 'center');
    });
    text(prompt, viewW / 2, viewH / 2 + 24 + lines.length * 28, 18, PALETTE.accent, 'center', 700);
  }

  function drawTitle(state) {
    drawWorld(state, null);
    context.fillStyle = 'rgba(4, 6, 14, 0.55)';
    context.fillRect(0, 0, viewW, viewH);
    text('STARLIGHT SURVEYOR', viewW / 2, 150, 58, PALETTE.text, 'center', 800);
    text('A survey run through the Aurelia system', viewW / 2, 190, 19, PALETTE.muted, 'center');
    const lines = [
      'Fly the survey ship SS Lumen. Chart all 7 worlds, bank 150 credits, dock home.',
      'Thrust with WASD or arrow keys — drift is real, fuel is not.',
      'E scans the nearest uncharted world. Click the map to set a waypoint.',
      'Scoop ore from drifting crystals. Dock at Haven Ring to sell it, refuel and repair.',
      'Gas giants refuel you. The star scoops fuel too — and cooks your hull.',
      'Null-G wells repel the ship and kill drag — hold Q for the Null Drive to flip the pull and siphon fuel from their cores.',
      'Asteroids hurt. Running dry in open space ends the run.',
    ];
    lines.forEach((line, i) => text(line, viewW / 2, 250 + i * 30, 17, PALETTE.text, 'center'));
    text('Press SPACE or click to launch', viewW / 2, 470, 20, PALETTE.accent, 'center', 700);
    text('SS Lumen · Aurelia system · survey season 2149', viewW / 2, 510, 14, PALETTE.muted, 'center');
  }

  function drawOver(state, best) {
    drawWorld(state, null);
    drawHud(state, best);
    const outcome = state.outcome;
    if (outcome === 'won') {
      overlay('SURVEY COMPLETE', [
        `All 7 worlds charted. ${state.discoveries} discoveries, ${state.credits} credits banked.`,
        `Time bonus +${state.timeBonus} · Final score ${state.finalScore} · Best ${Math.max(best, state.finalScore)}`,
        'Haven Ring logs the Aurelia system as surveyed. The Lumen flies again.',
      ], 'Press SPACE or R to fly another survey', PALETTE.fuel);
    } else if (outcome === 'destroyed') {
      overlay('SHIP LOST', [
        `The SS Lumen is gone. ${state.discoveries} discoveries, ${state.credits} credits banked.`,
        `Score ${state.finalScore} · Best ${best}`,
        'Haven Ring will send another ship. The system keeps its secrets.',
      ], 'Press SPACE or R to try again', '#ff8a6a');
    } else {
      overlay('STRANDED', [
        `Fuel gone, drifting dark. ${state.discoveries} discoveries, ${state.credits} credits banked.`,
        `Score ${state.finalScore} · Best ${best}`,
        'A rescue tug is on its way. Next time, watch the gauge.',
      ], 'Press SPACE or R to try again', '#ff8a6a');
    }
  }

  function draw(state, screen, best, waypoint) {
    updateCamera(state.ship);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else {
      drawWorld(state, waypoint);
      drawHud(state, best);
      if (screen === SCREEN_PAUSED) {
        context.fillStyle = 'rgba(4, 6, 14, 0.6)';
        context.fillRect(0, 0, viewW, viewH);
        text('PAUSED', viewW / 2, viewH / 2 - 10, 48, PALETTE.text, 'center', 800);
        text('P or Esc to resume · R to restart', viewW / 2, viewH / 2 + 34, 17, PALETTE.muted, 'center');
      }
    }
  }

  return { draw, screenToWorld };
}
