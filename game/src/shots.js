// Screenshot setups (?shot=ring|coast|cockpit|landing|complete&seed=7).
// Each places the aircraft mid-mission in a real game state — same physics
// fields, same renderer, same HUD — frozen at a photogenic moment so the
// store screenshots are honest renders of actual gameplay.
import { RINGS } from './world.js';
import { CFG } from './config.js';

function approach(f, ringIndex, back, alt, roll) {
  const r = RINGS[ringIndex];
  const prev = ringIndex === 0 ? { x: 0, y: -2650 } : RINGS[ringIndex - 1];
  let dx = r.x - prev.x, dy = r.y - prev.y;
  const len = Math.hypot(dx, dy); dx /= len; dy /= len;
  f.x = r.x - dx * back; f.y = r.y - dy * back;
  f.alt = alt; f.heading = Math.atan2(dx, dy);
  f.roll = roll; f.pitch = 0.03; f.vspeed = 2.4;
  f.ringsDone = ringIndex;
}
export function applyShot(f, name) {
  f.phase = 'flying';
  f.camera = 'chase';
  f.speed = 58; f.throttle = 0.82; f.fuel = 78; f.hull = 96;
  f.timeLeft = 196; f.elapsed = 44; f.propAngle = 0.7;
  if (name === 'ring') {
    approach(f, 1, 372, 290, 0.30);
    f.message = 'RING 1/8 CLEAR — River Bend next'; f.messageT = 3;
  } else if (name === 'coast') {
    approach(f, 2, 448, 294, -0.24);
    f.fuel = 69; f.timeLeft = 168;
    f.message = 'RING 2/8 CLEAR — Lake Shore next'; f.messageT = 3;
  } else if (name === 'cockpit') {
    approach(f, 5, 540, 418, 0.18);
    f.camera = 'cockpit'; f.fuel = 52; f.timeLeft = 121; f.speed = 63;
    f.message = 'RING 5/8 CLEAR — Village Turn next'; f.messageT = 3;
  } else if (name === 'landing') {
    f.ringsDone = RINGS.length;
    f.x = 30; f.y = CFG.runway.y - 852; f.alt = 80;
    f.heading = -0.035; f.pitch = -0.07; f.roll = 0.05; f.vspeed = -3.4;
    f.speed = 44; f.throttle = 0.34; f.fuel = 41; f.hull = 92; f.timeLeft = 67;
    f.message = 'ALL RINGS CLEAR — land on Runway 36'; f.messageT = 3;
  } else if (name === 'complete') {
    f.ringsDone = RINGS.length;
    f.x = 0; f.y = CFG.runway.y + 60; f.alt = 19.5;
    f.heading = 0; f.pitch = 0; f.roll = 0; f.vspeed = 0;
    f.speed = 0; f.throttle = 0; f.fuel = 38; f.hull = 92; f.timeLeft = 58;
    f.phase = 'won'; f.landingQuality = 'PERFECT';
    f.endReason = 'Touchdown on Runway 36 — a perfect landing.';
    f.scoreParts = { rings: 4000, time: 348, fuel: 342, landing: 1500, total: 6190 };
  } else {
    return false;
  }
  return true;
}
