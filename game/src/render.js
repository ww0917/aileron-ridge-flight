// Pseudo-3D chase/cockpit renderer. The world is projected with a simple
// pinhole camera glued behind (or inside) the aircraft; terrain is a mesh
// of coloured quads sampled in camera space, so detail is dense nearby and
// cheap at the horizon. No images, no libraries — canvas paths only.
import { CFG, clamp, lerp, wrapAngle } from './config.js';
import { RINGS, VILLAGES, terrainHeight, groundColor, isWater, riverX } from './world.js';
import { hash2, fbm } from './random.js';
import { targetOf } from './flight.js';

export function makeCamera(f, W, H) {
  const chase = f.camera === 'chase';
  const back = chase ? 40 : 0;
  const cam = {
    x: f.x - Math.sin(f.heading) * back,
    y: f.y - Math.cos(f.heading) * back,
    alt: f.alt + (chase ? 11 : 2.2),
    heading: f.heading,
    pitch: f.pitch * (chase ? 0.55 : 0.92),
    roll: f.roll * (chase ? 0.5 : 0.88),
    W, H, focal: H * 0.95, cx: W / 2, cy: H * 0.52,
    shakeX: 0, shakeY: 0,
  };
  if (f.shake > 0) {
    cam.shakeX = Math.sin(f.elapsed * 47) * f.shake * 5;
    cam.shakeY = Math.cos(f.elapsed * 39) * f.shake * 4;
  }
  return cam;
}
// Project a world point. Returns null behind the camera. Screen points are
// rotated by bank around the view centre so the horizon tilts as you roll.
export function project(cam, x, y, alt) {
  const dx = x - cam.x, dy = y - cam.y;
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const fwd = dx * sinH + dy * cosH;
  if (fwd < 6) return null;
  const right = dx * cosH - dy * sinH;
  const up = (alt - cam.alt) - fwd * Math.tan(cam.pitch);
  let sx = cam.cx + (right / fwd) * cam.focal;
  let sy = cam.cy - (up / fwd) * cam.focal;
  const rx = sx - cam.cx, ry = sy - cam.cy;
  const cr = Math.cos(-cam.roll), sr = Math.sin(-cam.roll);
  sx = cam.cx + rx * cr - ry * sr + cam.shakeX;
  sy = cam.cy + rx * sr + ry * cr + cam.shakeY;
  return { x: sx, y: sy, dist: fwd, scale: cam.focal / fwd };
}
function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function drawSky(ctx, cam, f, time) {
  const { W, H } = cam;
  const horizonY = cam.cy + Math.tan(cam.pitch) * cam.focal * 0.0 + cam.shakeY;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a6db4'); g.addColorStop(0.38, '#6fb3dd');
  g.addColorStop(0.55, '#cfe9f2'); g.addColorStop(0.62, '#f6e3bb');
  g.addColorStop(1, '#e8d9b0');
  ctx.save();
  ctx.translate(cam.cx, cam.cy); ctx.rotate(-cam.roll); ctx.translate(-cam.cx, -cam.cy);
  ctx.fillStyle = g; ctx.fillRect(-W * 0.4, -H * 0.6, W * 1.8, H * 2.2);
  // Sun, fixed over the north-east shoulder of the valley.
  const sunBearing = 0.7, dB = wrapAngle(sunBearing - cam.heading);
  if (Math.abs(dB) < 1.5) {
    const sx = cam.cx + Math.tan(dB) * cam.focal, sy = horizonY - H * 0.34;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 150);
    glow.addColorStop(0, 'rgba(255,246,200,0.95)');
    glow.addColorStop(0.18, 'rgba(255,226,150,0.55)');
    glow.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, 150, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(sx, sy, 26, 0, 7); ctx.fill();
  }
  // Distant ridge silhouette behind the terrain mesh, parallax by heading.
  ctx.beginPath();
  const baseY = horizonY + 6;
  ctx.moveTo(-W * 0.4, baseY);
  for (let sx = -W * 0.4; sx <= W * 1.4; sx += 36) {
    const bearing = cam.heading + (sx - cam.cx) / cam.focal;
    const ridgeH = 26 + fbm(Math.cos(bearing) * 2.2 + 5, Math.sin(bearing) * 2.2 - 3, f.seed + 5, 3) * 96
      + Math.max(0, Math.cos(bearing + 0.8)) * 44;      // taller to the NW
    ctx.lineTo(sx, baseY - ridgeH);
  }
  ctx.lineTo(W * 1.4, baseY); ctx.closePath();
  ctx.fillStyle = 'rgba(104,134,160,0.55)'; ctx.fill();
  ctx.restore();
  drawClouds(ctx, cam, f, time);
}
function drawClouds(ctx, cam, f, time) {
  // Puffy billboard clouds on a coarse deterministic lattice, drifting east.
  const cell = 900;
  const cx0 = Math.floor(f.x / cell), cy0 = Math.floor(f.y / cell);
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const gx = cx0 + i, gy = cy0 + j;
    if (hash2(gx, gy, f.seed + 900) < 0.42) continue;
    const wx = gx * cell + hash2(gx, gy, 1) * 500 + (time * 6) % cell;
    const wy = gy * cell + hash2(gx, gy, 2) * 500;
    const alt = 780 + hash2(gx, gy, 3) * 260;
    const p = project(cam, wx, wy, alt);
    if (!p || p.dist > 5200 || p.x < -260 || p.x > cam.W + 260) continue;
    const s = clamp(p.scale * 104, 12, 138);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const [ox, oy, r] of [[0, 0, 1], [-0.8, 0.16, 0.72], [0.85, 0.14, 0.78], [0.25, -0.3, 0.66], [-0.35, -0.24, 0.6]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.5, r * s, r * s * 0.42, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,214,232,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + s * 0.2, s * 1.05, s * 0.3, 0, 0, 7); ctx.fill();
  }
}

const ROWS = [48, 68, 94, 128, 172, 228, 300, 390, 500, 640, 820, 1040, 1320, 1680, 2140, 2720, 3480, 4460];
function drawTerrain(ctx, cam, f) {
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const cols = 38, spread = 1.55;
  // Precompute the mesh corners once, then paint far-to-near.
  const mesh = ROWS.map((d) => {
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const lat = (c / cols * 2 - 1) * spread * d;
      const wx = cam.x + sinH * d + cosH * lat;
      const wy = cam.y + cosH * d - sinH * lat;
      const h = terrainHeight(wx, wy, f.seed);
      row.push({ wx, wy, h, p: project(cam, wx, wy, h) });
    }
    return row;
  });
  for (let r = mesh.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = mesh[r][c], b = mesh[r][c + 1], d2 = mesh[r + 1][c + 1], e = mesh[r + 1][c];
      if (!a.p || !b.p || !d2.p || !e.p) continue;
      const mx = (a.wx + d2.wx) / 2, my = (a.wy + d2.wy) / 2, mh = (a.h + d2.h) / 2;
      poly(ctx, [a.p, b.p, d2.p, e.p], groundColor(mx, my, mh, f.seed));
      // Slope shading: faces tilted toward the sun get a warm wash, away a cool one.
      const slope = clamp((b.h - a.h) / 160 + (e.h - a.h) / 220, -0.5, 0.5);
      if (Math.abs(slope) > 0.04) {
        ctx.fillStyle = slope > 0 ? `rgba(255,240,200,${slope * 0.35})` : `rgba(30,50,80,${-slope * 0.4})`;
        ctx.fill();
      }
      // Distance haze so the valley melts into the sky.
      const haze = clamp((ROWS[r] - 1300) / 4200, 0, 0.5);
      if (haze > 0.02) { ctx.fillStyle = `rgba(205,228,240,${haze})`; ctx.fill(); }
    }
  }
  drawRoads(ctx, cam, f);
}
function ribbon(ctx, cam, points, width, fill) {
  // A ground ribbon through world points (roads), drawn segment by segment.
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len * width / 2, ny = dx / len * width / 2;
    const pts = [[x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x2 - nx, y2 - ny], [x2 + nx, y2 + ny]]
      .map(([x, y]) => project(cam, x, y, terrainHeight(x, y, 7) + 1.2));
    if (pts.every(Boolean)) poly(ctx, pts, fill);
  }
}
function drawRoads(ctx, cam, f) {
  const road = [];
  for (let y = -2400; y <= 1600; y += 200) road.push([riverX(y) + 150, y]);   // river road
  ribbon(ctx, cam, road, 13, '#9b9484');
  ribbon(ctx, cam, [[90, -1900], [420, -1500], [620, -620], [900, 100], [1500, 700], [1980, 980]], 13, '#a39a86');
  ribbon(ctx, cam, [[-60, -1900], [-420, -1560], [-700, -600], [-880, 1080]], 12, '#9b9484');
  // A bridge where the east road crosses the river.
  const by = -620, bx = riverX(by);
  const p1 = project(cam, bx - 90, by, 26), p2 = project(cam, bx + 90, by, 26);
  if (p1 && p2) {
    ctx.strokeStyle = '#cfd6da'; ctx.lineWidth = clamp(p1.scale * 7, 1.5, 9);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  }
}
function drawScenery(ctx, cam, f) {
  // Trees on a hashed lattice near the aircraft; denser in the foothills.
  const cell = 110, range = 13;
  const cx0 = Math.floor(f.x / cell), cy0 = Math.floor(f.y / cell);
  const items = [];
  for (let i = -range; i <= range; i++) for (let j = -range; j <= range; j++) {
    const gx = cx0 + i, gy = cy0 + j;
    const r = hash2(gx, gy, f.seed + 400);
    const wx = gx * cell + hash2(gx, gy, 11) * 80, wy = gy * cell + hash2(gx, gy, 12) * 80;
    const h = terrainHeight(wx, wy, f.seed);
    const density = h > 150 ? 0.62 : 0.3;
    if (r > density || isWater(wx, wy) || h > 460) continue;
    if (Math.abs(wx) < 190 && Math.abs(wy - CFG.runway.y) < 620) continue; // keep the strip clear
    const p = project(cam, wx, wy, h);
    if (!p || p.dist < 70 || p.dist > 2100 || p.x < -60 || p.x > cam.W + 60) continue;
    items.push({ p, h, size: 13 + hash2(gx, gy, 13) * 12, tone: hash2(gx, gy, 14) });
  }
  items.sort((a, b) => b.p.dist - a.p.dist);
  for (const t of items) {
    const s = clamp(t.p.scale * t.size, 2, 90);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(t.p.x - s * 0.05, t.p.y - s * 0.28, s * 0.1, s * 0.28);
    ctx.fillStyle = t.tone > 0.5 ? '#2f6b35' : '#3d7f3a';
    ctx.beginPath();
    ctx.moveTo(t.p.x, t.p.y - s * 1.35);
    ctx.lineTo(t.p.x - s * 0.42, t.p.y - s * 0.2);
    ctx.lineTo(t.p.x + s * 0.42, t.p.y - s * 0.2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(t.p.x, t.p.y - s * 1.35);
    ctx.lineTo(t.p.x - s * 0.42, t.p.y - s * 0.2);
    ctx.lineTo(t.p.x, t.p.y - s * 0.2);
    ctx.closePath(); ctx.fill();
  }
  // Village houses with pitched roofs + a spire, clustered per village.
  for (const v of VILLAGES) {
    if (Math.hypot(v.x - f.x, v.y - f.y) > 3000) continue;
    for (let k = 0; k < 26; k++) {
      const a = hash2(k, v.x, 21) * Math.PI * 2, rad = Math.sqrt(hash2(k, v.y, 22)) * v.r;
      const wx = v.x + Math.cos(a) * rad, wy = v.y + Math.sin(a) * rad;
      const h = terrainHeight(wx, wy, f.seed);
      const p = project(cam, wx, wy, h);
      if (!p || p.dist < 80 || p.dist > 2600) continue;
      const s = clamp(p.scale * 17, 2.5, 64), tall = k === 0 ? 2.1 : 1; // k=0 is the church
      ctx.fillStyle = k === 0 ? '#e8e2d2' : ['#e6d7bd', '#dcc7a8', '#efe6d4'][k % 3];
      ctx.fillRect(p.x - s * 0.5, p.y - s * tall, s, s * tall);
      ctx.fillStyle = k === 0 ? '#5a6b7a' : '#a5503c';
      ctx.beginPath();
      ctx.moveTo(p.x - s * 0.62, p.y - s * tall);
      ctx.lineTo(p.x, p.y - s * (tall + 0.55));
      ctx.lineTo(p.x + s * 0.62, p.y - s * tall);
      ctx.closePath(); ctx.fill();
    }
  }
}
function drawRunway(ctx, cam, f, time) {
  const rw = CFG.runway;
  const corners = [[-rw.width / 2, -rw.length / 2], [rw.width / 2, -rw.length / 2],
                   [rw.width / 2, rw.length / 2], [-rw.width / 2, rw.length / 2]]
    .map(([dx, dy]) => project(cam, rw.x + dx, rw.y + dy, 19));
  if (!corners.every(Boolean)) return;
  poly(ctx, corners, '#3c4147');
  // Apron + hangars beside the strip.
  const apron = [[70, -260], [230, -260], [230, 60], [70, 60]]
    .map(([dx, dy]) => project(cam, rw.x + dx, rw.y + dy, 19));
  if (apron.every(Boolean)) poly(ctx, apron, '#6d7278');
  for (let i = 0; i < 3; i++) {
    const p = project(cam, rw.x + 150, rw.y - 190 + i * 110, 19);
    if (p) {
      const s = clamp(p.scale * 34, 3, 90);
      ctx.fillStyle = '#8fa3ad'; ctx.fillRect(p.x - s / 2, p.y - s * 0.42, s, s * 0.42);
      ctx.fillStyle = '#c65b3f';
      ctx.beginPath(); ctx.moveTo(p.x - s * 0.56, p.y - s * 0.42);
      ctx.lineTo(p.x, p.y - s * 0.72); ctx.lineTo(p.x + s * 0.56, p.y - s * 0.42);
      ctx.closePath(); ctx.fill();
    }
  }
  // Centreline dashes, threshold piano keys, edge lines and lights.
  ctx.lineCap = 'round';
  for (let d = -rw.length / 2 + 40; d < rw.length / 2 - 30; d += 64) {
    const a = project(cam, rw.x, rw.y + d, 19.6), b = project(cam, rw.x, rw.y + d + 34, 19.6);
    if (a && b) {
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = clamp(a.scale * 2.4, 1, 7);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  for (const side of [-1, 1]) {
    const a = project(cam, rw.x + side * (rw.width / 2 - 3), rw.y - rw.length / 2, 19.6);
    const b = project(cam, rw.x + side * (rw.width / 2 - 3), rw.y + rw.length / 2, 19.6);
    if (a && b) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = clamp(a.scale * 1.4, 1, 4);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let d = -rw.length / 2; d <= rw.length / 2; d += 76) {
      const p = project(cam, rw.x + side * (rw.width / 2 + 4), rw.y + d, 20.5);
      if (p) {
        const blink = Math.sin(time * 3 + d) > 0;
        ctx.fillStyle = blink ? '#ffe9a3' : '#c9a94e';
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 1.7, 1.2, 5), 0, 7); ctx.fill();
      }
    }
  }
  for (let k = -3; k <= 3; k++) {
    if (k === 0) continue;
    const a = project(cam, rw.x + k * 8, rw.y - rw.length / 2 + 8, 19.6);
    const b = project(cam, rw.x + k * 8, rw.y - rw.length / 2 + 52, 19.6);
    if (a && b) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = clamp(a.scale * 3.4, 1, 9);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // PAPI lights: white/white = on glidepath.
  for (let k = 0; k < 4; k++) {
    const p = project(cam, rw.x - rw.width / 2 - 16 - k * 7, rw.y - rw.length / 2 + 150, 21);
    if (p) {
      ctx.fillStyle = k < 2 ? '#ffffff' : '#ff4d4d';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2, 1.4, 6), 0, 7); ctx.fill();
    }
  }
  // Approach light bars marching south from the threshold, sequenced flash.
  for (let k = 1; k <= 6; k++) {
    const ly = rw.y - rw.length / 2 - k * 62;
    const seq = Math.floor(time * 2.4) % 6 === k - 1;
    for (let j = -2; j <= 2; j++) {
      const p = project(cam, rw.x + j * 9, ly, 20.5);
      if (p) {
        ctx.fillStyle = seq ? '#ffffff' : '#ffd94d';
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * (seq ? 2.6 : 1.7), 1.2, 6), 0, 7); ctx.fill();
      }
    }
  }
  // Winds cone by the apron.
  const wp = project(cam, rw.x + 96, rw.y + 130, 19);
  if (wp) {
    const s = clamp(wp.scale * 16, 3, 44);
    ctx.strokeStyle = '#e8ecee'; ctx.lineWidth = Math.max(1.4, s * 0.07);
    ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wp.x, wp.y - s); ctx.stroke();
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.moveTo(wp.x, wp.y - s);
    ctx.lineTo(wp.x + s * 0.95, wp.y - s * 0.86); ctx.lineTo(wp.x, wp.y - s * 0.7);
    ctx.closePath(); ctx.fill();
  }
}
function ringBasis(i) {
  const r = RINGS[i];
  const prev = i === 0 ? { x: 0, y: -2650 } : RINGS[i - 1];
  const next = i === RINGS.length - 1 ? { x: CFG.runway.x, y: CFG.runway.y } : RINGS[i + 1];
  let nx = next.x - prev.x, ny = next.y - prev.y;
  const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
  return { ux: ny, uy: -nx };   // horizontal axis of the ring plane
}
function drawRings(ctx, cam, f, time) {
  const order = RINGS.map((r, i) => ({ r, i, d: Math.hypot(r.x - f.x, r.y - f.y) }))
    .sort((a, b) => b.d - a.d);
  for (const { r, i } of order) {
    const done = i < f.ringsDone, isNext = i === f.ringsDone;
    const { ux, uy } = ringBasis(i);
    const pts = [];
    for (let k = 0; k <= 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const px = r.x + ux * Math.cos(a) * CFG.ringRadius;
      const py = r.y + uy * Math.cos(a) * CFG.ringRadius;
      const p = project(cam, px, py, r.alt + Math.sin(a) * CFG.ringRadius);
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (!pts.length) continue;
    const centre = project(cam, r.x, r.y, r.alt);
    const pulse = isNext ? 0.75 + Math.sin(time * 4.2) * 0.25 : 1;
    const col = done ? CFG.colors.ringDone : isNext ? CFG.colors.ringNext : CFG.colors.ringTodo;
    const trace = (width, style) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
    };
    if (isNext) {
      // Beacon pillar so the target reads from across the valley.
      const foot = project(cam, r.x, r.y, terrainHeight(r.x, r.y, f.seed));
      const top = project(cam, r.x, r.y, r.alt + 340);
      if (foot && top) {
        const grad = ctx.createLinearGradient(foot.x, foot.y, top.x, top.y);
        grad.addColorStop(0, 'rgba(255,217,77,0)');
        grad.addColorStop(0.5, `rgba(255,217,77,${0.34 * pulse})`);
        grad.addColorStop(1, 'rgba(255,217,77,0)');
        ctx.strokeStyle = grad; ctx.lineWidth = clamp(centre.scale * 7, 3, 26);
        ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      }
      trace(clamp(centre.scale * 9, 5, 42) * pulse, 'rgba(255,190,40,0.30)');
    }
    trace(clamp(centre.scale * 3.4, 2, 16), col);
    trace(clamp(centre.scale * 1.3, 1, 6), 'rgba(255,255,255,0.9)');
    // Chevrons on the next ring pointing the way through.
    if (isNext && centre.dist < 2600) {
      ctx.fillStyle = col;
      ctx.font = `700 ${clamp(centre.scale * 17, 13, 44)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), centre.x, centre.y - CFG.ringRadius * centre.scale - 12);
    }
    // Marker balloons at the ring's cardinal points.
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const px = r.x + ux * Math.cos(a) * CFG.ringRadius;
      const py = r.y + uy * Math.cos(a) * CFG.ringRadius;
      const p = project(cam, px, py, r.alt + Math.sin(a) * CFG.ringRadius);
      if (p) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 3.4, 2, 11), 0, 7); ctx.fill();
      }
    }
  }
  // Runway target beacon once the rings are done.
  if (f.ringsDone >= RINGS.length) {
    const t = targetOf(f);
    const foot = project(cam, t.x, t.y, 19), top = project(cam, t.x, t.y, 430);
    if (foot && top) {
      ctx.strokeStyle = 'rgba(93,240,138,0.4)';
      ctx.lineWidth = clamp(foot.scale * 8, 3, 26);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    }
  }
}
export function drawScene(ctx, cam, f, time) {
  drawSky(ctx, cam, f, time);
  drawTerrain(ctx, cam, f);
  drawRunway(ctx, cam, f, time);
  drawScenery(ctx, cam, f);
  drawRings(ctx, cam, f, time);
  // Speed streaks at boost: short lines rushing past the canopy edges.
  if (f.speed > 74 && f.phase === 'flying') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    for (let k = 0; k < 14; k++) {
      const a = hash2(k, Math.floor(time * 9), 5) * Math.PI * 2;
      const r0 = 240 + hash2(k, 3, 6) * 260;
      const x = cam.cx + Math.cos(a) * r0, y = cam.cy + Math.sin(a) * r0 * 0.62;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 44, y + Math.sin(a) * 28); ctx.stroke();
    }
  }
  if (f.ringFlash > 0) {
    ctx.fillStyle = `rgba(255,230,140,${f.ringFlash * 0.16})`;
    ctx.fillRect(0, 0, cam.W, cam.H);
  }
}
export { lerp };
