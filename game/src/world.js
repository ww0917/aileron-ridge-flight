// The valley of Aileron Ridge: a river plain with patchwork fields, a lake
// and coast to the east, forested foothills, and a snow-capped ridge wall to
// the north-west. Everything is a function of (x, y, seed) — no map data.
import { CFG, clamp, lerp } from './config.js';
import { fbm, hash2 } from './random.js';

// The 8-ring course: a sweeping tour — valley, river bend, lake shore,
// ridge shoulder, village, coast, then home to the runway heading.
export const RINGS = [
  { x: 0,     y: -900,  alt: 240, name: 'Valley Gate' },
  { x: 750,   y: -250,  alt: 300, name: 'River Bend' },
  { x: 1550,  y: 450,   alt: 260, name: 'Lake Shore' },
  { x: 1150,  y: 1350,  alt: 430, name: 'Pine Shoulder' },
  { x: 150,   y: 1850,  alt: 520, name: 'Ridge Crown' },
  { x: -950,  y: 1250,  alt: 400, name: 'Village Turn' },
  { x: -1450, y: 250,   alt: 290, name: 'West Fields' },
  { x: -650,  y: -950,  alt: 230, name: 'Home Straight' },
];
// Villages: clusters of houses with a church spire, used by the renderer
// and named on the minimap.
export const VILLAGES = [
  { x: -880, y: 1080, name: 'Millbrook', r: 260 },
  { x: 620,  y: -620, name: 'Fordham',   r: 220 },
  { x: 1980, y: 980,  name: 'Laketon',   r: 240 },
  { x: -420, y: -1560, name: 'Strip Town', r: 200 },
];
export const LAKE = { x: 2350, y: 250, rx: 950, ry: 1500 };
// River centreline: a lazy S running south past the runway to the lake.
export function riverX(y) { return 620 * Math.sin(y / 1050) + 260 * Math.sin(y / 430 + 1.7); }
export function distToRiver(x, y) { return Math.abs(x - riverX(y)); }
export function lakeFactor(x, y) {
  const dx = (x - LAKE.x) / LAKE.rx, dy = (y - LAKE.y) / LAKE.ry;
  return dx * dx + dy * dy; // <1 inside the lake
}
function smoothstep(a, b, v) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// Terrain height in metres. Flat valley floor near the course, rising to a
// ridge wall in the north-west; flattened hard around the runway and sunk
// under the lake and river so water sits in a bed.
export function terrainHeight(x, y, seed = 7) {
  const ridge = smoothstep(900, 3400, -x * 0.72 + y * 0.85 + 500);
  const hills = fbm(x / 1500 + 9, y / 1500 - 4, seed, 4);
  const detail = fbm(x / 380, y / 380, seed + 31, 3);
  let h = 14 + hills * 80 + detail * 22 + ridge * ridge * (470 + hills * 400);
  // Gentle eastern shore falling toward the lake.
  h = lerp(h, 6, smoothstep(1500, 2300, x) * 0.8);
  // Carve the river bed and lake basin.
  h = lerp(2, h, smoothstep(40, 190, distToRiver(x, y)));
  h = lerp(-6, h, smoothstep(0.72, 1.12, lakeFactor(x, y)));
  // Flatten the airfield plateau.
  const rw = CFG.runway;
  const dRun = Math.hypot(x - rw.x, y - rw.y);
  h = lerp(18, h, smoothstep(520, 980, dRun));
  return h;
}
export function isWater(x, y) {
  return lakeFactor(x, y) < 0.94 || distToRiver(x, y) < 40;
}
// Ground colour for a terrain quad: patchwork fields on the plain (cell
// hash picks the crop), meadow, forest, rock and snow by height, sand at
// the shore, water blue. Slight per-cell jitter keeps it painterly.
const FIELDS = ['#7fae4c', '#a9bd4e', '#d9b95c', '#6d9c46', '#c8a24b', '#8fbf5a', '#b7c25e', '#5f9448'];
export function groundColor(x, y, h, seed = 7) {
  if (isWater(x, y)) return lakeFactor(x, y) < 0.94 ? '#2e7fb8' : '#3a93c4';
  const rw = CFG.runway;
  if (Math.abs(x - rw.x) < 150 && Math.abs(y - rw.y) < 560) return '#8a9a5b'; // airfield grass
  if (h > 640) return '#eef3f7';                    // snowfields
  if (h > 430) return '#8d9299';                    // bare rock
  if (h > 300) return '#5d7a52';                    // high pasture / scree mix
  if (h > 170) return '#4a7a44';                    // forested foothills
  if (lakeFactor(x, y) < 1.22) return '#d9c489';    // sandy shore
  if (distToRiver(x, y) < 120) return '#79a85a';    // river meadow
  const cx = Math.floor(x / 300), cy = Math.floor(y / 300);
  const pick = hash2(cx, cy, seed + 77);
  // Field boundaries: darken near cell edges so the patchwork reads.
  const fx = Math.abs(((x / 300) % 1 + 1) % 1 - 0.5), fy = Math.abs(((y / 300) % 1 + 1) % 1 - 0.5);
  if (fx > 0.47 || fy > 0.47) return '#55763d';
  return FIELDS[Math.floor(pick * FIELDS.length) % FIELDS.length];
}
// Is this point on the runway strip itself (for landing checks)?
export function onRunway(x, y) {
  const rw = CFG.runway;
  return Math.abs(x - rw.x) <= rw.width / 2 + 6 && Math.abs(y - rw.y) <= rw.length / 2;
}
export function runwayGroundAlt() { return 18; }
