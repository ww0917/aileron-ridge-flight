// Flight model + mission state. Arcade-honest physics: throttle drives
// airspeed, pitch trades speed for altitude, bank turns the aircraft,
// stall bites below stall speed, fuel and hull are real resources.
import { CFG, clamp, wrapAngle } from './config.js';
import { RINGS, terrainHeight, onRunway, runwayGroundAlt } from './world.js';

export function newFlight(seed = 7) {
  return {
    seed, phase: 'title',           // title | flying | paused | won | lost
    x: 0, y: -2650, alt: 230,       // on final approach south of the strip
    heading: 0, pitch: 0.02, roll: 0,
    speed: 52, throttle: 0.72, vspeed: 0,
    fuel: CFG.startFuel, hull: CFG.startHull,
    ringsDone: 0, timeLeft: CFG.missionSeconds, elapsed: 0,
    camera: 'chase', muted: false,
    message: '', messageT: 0, warn: '',
    landingQuality: '', scoreParts: null, endReason: '',
    propAngle: 0, shake: 0, ringFlash: 0, scrapeT: 0,
  };
}
export function targetOf(f) {
  if (f.ringsDone < RINGS.length) {
    const r = RINGS[f.ringsDone];
    return { kind: 'ring', x: r.x, y: r.y, alt: r.alt, name: r.name, index: f.ringsDone };
  }
  return { kind: 'runway', x: CFG.runway.x, y: CFG.runway.y, alt: runwayGroundAlt() + 30, name: 'Runway 36' };
}
export function distanceTo(f, t) { return Math.hypot(t.x - f.x, t.y - f.y, t.alt - f.alt); }
export function bearingTo(f, t) { return Math.atan2(t.x - f.x, t.y - f.y); }

function finish(f, won, reason, events) {
  f.phase = won ? 'won' : 'lost';
  f.endReason = reason;
  const ringScore = f.ringsDone * CFG.score.ring;
  const timeBonus = won ? Math.round(f.timeLeft) * CFG.score.timeBonusPerSec : 0;
  const fuelBonus = won ? Math.round(f.fuel) * CFG.score.fuelBonusPerUnit : 0;
  const landing = won ? (f.landingQuality === 'PERFECT' ? CFG.score.landingPerfect
    : f.landingQuality === 'GOOD' ? CFG.score.landingGood : CFG.score.landingRough) : 0;
  f.scoreParts = { rings: ringScore, time: timeBonus, fuel: fuelBonus, landing,
                   total: ringScore + timeBonus + fuelBonus + landing };
  events.push(won ? 'win' : 'lose');
}

// Advance the simulation by dt seconds. `input` is the polled control state
// from input.js. Returns event names ('ring', 'warn', 'crash', ...) so the
// audio layer can react without the model knowing about sound.
export function stepFlight(f, input, dt) {
  const events = [];
  if (f.phase !== 'flying') return events;
  f.elapsed += dt; f.timeLeft -= dt;
  f.messageT = Math.max(0, f.messageT - dt);
  f.ringFlash = Math.max(0, f.ringFlash - dt);
  f.shake = Math.max(0, f.shake - dt * 2.2);
  f.propAngle += dt * (6 + f.throttle * 46);

  // --- controls ---------------------------------------------------------
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.55, 0, 1);
  const pitchTarget = input.pitch * 0.42;                    // ±24°
  f.pitch += clamp(pitchTarget - f.pitch, -dt * 1.5, dt * 1.5);
  const rollTarget = input.roll * 0.95;                      // ±54° bank
  f.roll += clamp(rollTarget - f.roll, -dt * 2.6, dt * 2.6);
  if (input.mouseSteer) {                                    // mouse nudges bank/pitch
    f.roll = clamp(f.roll + input.mouseX * dt * 1.4, -1.05, 1.05);
    f.pitch = clamp(f.pitch - input.mouseY * dt * 0.8, -0.5, 0.5);
  }
  // Coordinated turn: bank angle and speed set the turn rate.
  const turnRate = Math.tan(f.roll) * 9.81 / Math.max(24, f.speed);
  f.heading = wrapAngle(f.heading + clamp(turnRate, -0.85, 0.85) * dt);

  // --- energy -----------------------------------------------------------
  const boost = input.boost && f.fuel > 0;
  const brake = input.brake;
  let targetSpeed = 16 + f.throttle * (CFG.cruiseSpeed - 16);
  if (boost) targetSpeed = CFG.boostSpeed;
  if (brake) targetSpeed = Math.min(targetSpeed, 34);
  if (f.fuel <= 0) targetSpeed = 20;                          // glide
  // Climbing bleeds speed, diving gains it — the oldest rule in flying.
  targetSpeed -= Math.sin(f.pitch) * 26;
  const accel = f.speed < targetSpeed ? 7.5 : 11;
  f.speed += clamp(targetSpeed - f.speed, -accel * dt, accel * dt);
  f.speed = clamp(f.speed, 8, 105);

  const stalled = f.speed < CFG.stallSpeed;
  let climb = Math.sin(f.pitch) * f.speed;
  if (stalled) climb -= (CFG.stallSpeed - f.speed) * 0.85;   // nose drops, sink builds
  f.vspeed += clamp(climb - f.vspeed, -dt * 14, dt * 14);
  f.alt = clamp(f.alt + f.vspeed * dt, 0, CFG.maxAltitude);
  const groundSpeed = Math.cos(f.pitch) * f.speed;
  f.x += Math.sin(f.heading) * groundSpeed * dt;
  f.y += Math.cos(f.heading) * groundSpeed * dt;

  // --- resources --------------------------------------------------------
  if (f.fuel > 0) f.fuel = Math.max(0, f.fuel - dt * (0.26 + f.throttle * 0.46 + (boost ? 1.35 : 0)));
  f.warn = '';
  if (stalled) { f.warn = 'STALL — nose down, add power'; if (Math.floor(f.elapsed * 2) !== Math.floor((f.elapsed - dt) * 2)) events.push('alarm'); }
  else if (f.fuel <= 0) f.warn = 'FUEL EMPTY — glide to the runway';
  else if (f.fuel < 18) f.warn = 'LOW FUEL';
  else if (Math.hypot(f.x, f.y) > CFG.worldRadius) f.warn = 'TURN BACK — leaving the valley';

  // --- rings ------------------------------------------------------------
  const t = targetOf(f);
  if (t.kind === 'ring' && distanceTo(f, t) < CFG.ringRadius) {
    f.ringsDone++;
    f.ringFlash = 1;
    f.message = f.ringsDone >= RINGS.length
      ? 'ALL RINGS CLEAR — land on Runway 36'
      : `RING ${f.ringsDone}/${RINGS.length} — ${RINGS[f.ringsDone].name} next`;
    f.messageT = 3.2;
    events.push('ring');
  }

  // --- ground contact ---------------------------------------------------
  const ground = terrainHeight(f.x, f.y, f.seed);
  const agl = f.alt - ground;
  if (agl <= 1.5) {
    const onStrip = onRunway(f.x, f.y);
    const aligned = Math.abs(wrapAngle(f.heading - CFG.runway.heading)) < 0.42
      || Math.abs(wrapAngle(f.heading - CFG.runway.heading - Math.PI)) < 0.42;
    if (onStrip && f.ringsDone >= RINGS.length) {
      const s = CFG.safeLanding;
      if (f.speed > s.maxSpeed + 16 || f.vspeed < -s.maxSink - 6) {
        f.hull = 0; finish(f, false, 'You slammed into the runway too fast and broke the aircraft.', events);
      } else {
        f.landingQuality = (f.vspeed > -2.2 && f.speed >= s.minSpeed && f.speed <= s.maxSpeed && aligned && Math.abs(f.roll) < 0.18)
          ? 'PERFECT' : (f.vspeed > -4.5 && aligned) ? 'GOOD' : 'ROUGH';
        if (f.landingQuality === 'ROUGH') f.hull = Math.max(8, f.hull - 22);
        finish(f, true, `Touchdown on Runway 36 — a ${f.landingQuality.toLowerCase()} landing.`, events);
      }
      return events;
    }
    if (onStrip && f.vspeed > -6 && f.speed < 62 && aligned) {
      // A practice touch-and-go before the rings are done: bounce back up.
      f.alt = ground + 26; f.vspeed = 6; f.pitch = 0.14;
      f.message = 'TOUCH-AND-GO — finish the rings, then land'; f.messageT = 3;
      events.push('touchgo');
    } else if (agl <= 0.4 && f.vspeed < -3.2) {
      f.hull = 0;
      finish(f, false, onStrip ? 'Hard arrival on the strip — gear collapsed.'
        : 'You flew into the terrain. The ridge keeps its secrets.', events);
      events.push('crash');
      return events;
    } else {
      // Scraping along the ground: hull grinds away, speed bleeds.
      f.alt = ground + 1.6; f.vspeed = Math.max(f.vspeed, 0);
      f.speed = Math.max(14, f.speed - dt * 16);
      f.hull -= dt * 26; f.shake = Math.min(1, f.shake + dt * 3);
      f.warn = 'TERRAIN — CLIMB!';
      f.scrapeT += dt;
      if (f.scrapeT > 0.4) { events.push('scrape'); f.scrapeT = 0; }
      if (f.hull <= 0) { finish(f, false, 'The airframe gave up after too much terrain contact.', events); return events; }
    }
  } else if (agl < 42 && f.vspeed < -4) {
    f.warn = 'PULL UP';
  }

  // --- clock ------------------------------------------------------------
  if (f.timeLeft <= 0) {
    finish(f, false, 'Time expired over the valley. The judges pack up their clipboards.', events);
  } else if (f.fuel <= 0 && f.alt - ground < 3 && f.ringsDone < RINGS.length) {
    finish(f, false, 'Out of fuel and out of altitude, short of the runway.', events);
  }
  return events;
}
export function scoreSoFar(f) {
  return f.ringsDone * CFG.score.ring;
}
