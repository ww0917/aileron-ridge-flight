// Aileron Ridge — shared tuning constants. One place for every number the
// flight model, renderer and HUD agree on, so balance tweaks stay honest.
export const CFG = {
  title: 'AILERON RIDGE',
  subtitle: 'Ring-Run Flight',
  missionSeconds: 240,          // 4:00 on the clock
  ringCount: 8,
  ringRadius: 68,               // metres; forgiving on purpose, reads from afar
  startFuel: 100,
  startHull: 100,
  stallSpeed: 27,               // m/s (~52 kt) — below this the wing quits
  cruiseSpeed: 62,              // m/s at full throttle, level
  boostSpeed: 88,
  maxAltitude: 1400,
  worldRadius: 5200,            // soft boundary; turn-back warning beyond
  runway: { x: 0, y: -1900, heading: 0, length: 760, width: 64 },
  safeLanding: { minSpeed: 30, maxSpeed: 58, maxSink: 7, maxBank: 0.35 },
  score: { ring: 500, timeBonusPerSec: 6, fuelBonusPerUnit: 9,
           landingPerfect: 1500, landingGood: 900, landingRough: 400 },
  colors: {
    ink: '#0b1c2c', panel: 'rgba(8,26,40,0.84)', panelEdge: 'rgba(140,220,255,0.55)',
    hud: '#c9f2ff', hudDim: '#7fb6cc', amber: '#ffc857', green: '#5df08a',
    red: '#ff5a5a', ringNext: '#ffd94d', ringDone: '#5df08a', ringTodo: '#7fd4ff',
  },
};
export const DEG = Math.PI / 180;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
export const headingDeg = (h) => ((h / DEG) % 360 + 360) % 360;
export const compassName = (deg) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
export const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
