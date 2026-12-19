// Heads-up display: compass tape, speed/altitude tapes, artificial horizon,
// mission checklist, fuel/hull bars, minimap, target arrow — everything a
// pilot needs readable at a glance, drawn over either camera.
import { CFG, clamp, headingDeg, compassName, fmtTime, wrapAngle } from './config.js';
import { RINGS, VILLAGES, LAKE, riverX, terrainHeight } from './world.js';
import { targetOf, distanceTo, bearingTo, scoreSoFar } from './flight.js';
import { project } from './render.js';

const C = CFG.colors;
function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = C.panel; ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, s, x, y, size, col = C.hud, align = 'left', weight = 700) {
  ctx.fillStyle = col;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function compassTape(ctx, W, f) {
  const w = Math.min(520, W * 0.46), x = W / 2 - w / 2, y = 14, h = 44;
  panel(ctx, x, y, w, h);
  const deg = headingDeg(f.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 9); ctx.clip();
  for (let d = Math.floor((deg - 70) / 5) * 5; d <= deg + 70; d += 5) {
    const sx = W / 2 + (d - deg) * (w / 130);
    const norm = ((d % 360) + 360) % 360;
    ctx.strokeStyle = norm % 45 === 0 ? '#ffffff' : C.hudDim;
    ctx.lineWidth = norm % 45 === 0 ? 2.4 : 1.3;
    ctx.beginPath(); ctx.moveTo(sx, y + h - 8);
    ctx.lineTo(sx, y + h - (norm % 45 === 0 ? 20 : 14)); ctx.stroke();
    if (norm % 45 === 0) text(ctx, compassName(norm), sx, y + 15, 16, '#ffffff', 'center', 800);
    else if (norm % 30 === 0) text(ctx, String(norm / 10).padStart(2, '0'), sx, y + 14, 11, C.hudDim, 'center');
  }
  ctx.restore();
  // Lubber line + digital heading.
  ctx.fillStyle = C.amber;
  ctx.beginPath(); ctx.moveTo(W / 2 - 8, y + h + 1); ctx.lineTo(W / 2 + 8, y + h + 1);
  ctx.lineTo(W / 2, y + h + 11); ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(deg)).padStart(3, '0')}° ${compassName(deg)}`, W / 2, y + h + 24, 15, C.amber, 'center', 800);
}
function tape(ctx, x, y, w, h, value, step, label, unit, dangerLow) {
  panel(ctx, x, y, w, h);
  text(ctx, label, x + w / 2, y + 15, 11, C.hudDim, 'center', 800);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 26, w - 6, h - 52, 8); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const sy = y + h / 2 - (v - value) / step * 34;
    if (Math.abs(sy - (y + h / 2)) < 24) continue;   // keep the value window clean
    ctx.strokeStyle = C.hudDim; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + w - 16, sy); ctx.lineTo(x + w - 6, sy); ctx.stroke();
    text(ctx, String(v), x + w - 20, sy, 13, C.hud, 'right');
  }
  ctx.restore();
  // Current-value window.
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 17, w - 12, 34, 8);
  ctx.fillStyle = dangerLow ? 'rgba(160,30,30,0.85)' : 'rgba(10,60,90,0.9)'; ctx.fill();
  ctx.strokeStyle = dangerLow ? C.red : C.amber; ctx.lineWidth = 1.8; ctx.stroke();
  text(ctx, String(Math.round(value)), x + w / 2, y + h / 2 - 2, 21, '#ffffff', 'center', 800);
  text(ctx, unit, x + w / 2, y + h - 13, 10, C.hudDim, 'center', 800);
}
function missionPanel(ctx, f) {
  const x = 16, y = 16, w = 252, h = 196;
  panel(ctx, x, y, w, h);
  text(ctx, '✈ AILERON RIDGE', x + 14, y + 20, 15, '#ffffff', 'left', 800);
  text(ctx, `TIME ${fmtTime(f.timeLeft)}`, x + w - 14, y + 20, 15,
       f.timeLeft < 30 ? C.red : C.amber, 'right', 800);
  const t = targetOf(f);
  text(ctx, t.kind === 'ring' ? `NEXT: RING ${f.ringsDone + 1} · ${t.name}` : 'NEXT: LAND · Runway 36',
       x + 14, y + 44, 13, C.amber, 'left', 800);
  // Ring checklist: 8 pips, done green, next pulsing gold, todo hollow.
  for (let i = 0; i < RINGS.length; i++) {
    const px = x + 22 + i * 27, py = y + 72;
    ctx.beginPath(); ctx.arc(px, py, 10, 0, 7);
    if (i < f.ringsDone) { ctx.fillStyle = C.green; ctx.fill(); }
    else if (i === f.ringsDone) { ctx.fillStyle = C.amber; ctx.fill(); }
    else { ctx.strokeStyle = C.hudDim; ctx.lineWidth = 2; ctx.stroke(); }
    text(ctx, i < f.ringsDone ? '✓' : String(i + 1), px, py + 0.5, 11,
         i <= f.ringsDone ? '#0b1c2c' : C.hudDim, 'center', 800);
  }
  text(ctx, `RINGS ${f.ringsDone}/${RINGS.length}`, x + 14, y + 98, 13, C.hud);
  text(ctx, `SCORE ${scoreSoFar(f)}`, x + w - 14, y + 98, 13, C.hud, 'right');
  // Fuel and hull bars with labels.
  const bar = (by, label, frac, col) => {
    text(ctx, label, x + 14, by, 11, C.hudDim, 'left', 800);
    ctx.beginPath(); ctx.roundRect(x + 62, by - 7, w - 76, 14, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(x + 62, by - 7, Math.max(0, (w - 76) * clamp(frac, 0, 1)), 14, 7);
    ctx.fillStyle = col; ctx.fill();
  };
  bar(y + 126, 'FUEL', f.fuel / 100, f.fuel < 18 ? C.red : C.amber);
  bar(y + 152, 'HULL', f.hull / 100, f.hull < 35 ? C.red : C.green);
  text(ctx, `THR ${Math.round(f.throttle * 100)}%`, x + 14, y + 178, 12, C.hudDim);
  const agl = Math.max(0, Math.round((f.alt - terrainHeight(f.x, f.y, f.seed)) * 3.281));
  text(ctx, `AGL ${agl} FT`, x + w - 14, y + 178, 12, agl < 200 ? C.red : C.hudDim, 'right');
}
function minimap(ctx, W, H, f) {
  const size = 178, x = W - size - 16, y = H - size - 16;
  panel(ctx, x, y, size, size, 14);
  const scale = size / 6400;                       // world ±3200 m
  const mx = (wx) => x + size / 2 + wx * scale;
  const my = (wy) => y + size / 2 - wy * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 11); ctx.clip();
  ctx.fillStyle = '#7fae5e'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#5d7a52';                        // ridge shading NW
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + size * 0.62, y);
  ctx.lineTo(x, y + size * 0.66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e7fb8';                        // lake
  ctx.beginPath(); ctx.ellipse(mx(LAKE.x), my(LAKE.y), LAKE.rx * scale, LAKE.ry * scale, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3a93c4'; ctx.lineWidth = 3;   // river
  ctx.beginPath();
  for (let wy = -3000; wy <= 3000; wy += 200) {
    const px = mx(riverX(wy)), py = my(wy);
    if (wy === -3000) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (const v of VILLAGES) {                       // villages
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.arc(mx(v.x), my(v.y), 3.4, 0, 7); ctx.fill();
  }
  // Course line through remaining rings to the runway.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]); ctx.beginPath();
  ctx.moveTo(mx(f.x), my(f.y));
  for (let i = f.ringsDone; i < RINGS.length; i++) ctx.lineTo(mx(RINGS[i].x), my(RINGS[i].y));
  ctx.lineTo(mx(CFG.runway.x), my(CFG.runway.y)); ctx.stroke(); ctx.setLineDash([]);
  RINGS.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(mx(r.x), my(r.y), i === f.ringsDone ? 7 : 5, 0, 7);
    ctx.fillStyle = i < f.ringsDone ? C.green : i === f.ringsDone ? C.amber : '#ffffff';
    ctx.fill(); ctx.strokeStyle = '#0b1c2c'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, String(i + 1), mx(r.x), my(r.y) + 0.5, 8, '#0b1c2c', 'center', 800);
  });
  // Runway strip.
  ctx.save(); ctx.translate(mx(CFG.runway.x), my(CFG.runway.y));
  ctx.fillStyle = '#2c343a'; ctx.fillRect(-3, -CFG.runway.length * scale / 2, 6, CFG.runway.length * scale);
  ctx.restore();
  text(ctx, '36', mx(CFG.runway.x) + 12, my(CFG.runway.y), 10, '#ffffff', 'left', 800);
  // Aircraft arrow.
  ctx.save(); ctx.translate(mx(f.x), my(f.y)); ctx.rotate(f.heading);
  ctx.fillStyle = '#ffdf4d'; ctx.strokeStyle = '#0b1c2c'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  text(ctx, 'N ↑', x + size - 22, y + 15, 11, '#ffffff', 'center', 800);
}
function targetCue(ctx, W, H, cam, f, time) {
  const t = targetOf(f);
  const dist = distanceTo(f, t);
  const p = project(cam, t.x, t.y, t.alt);
  const label = t.kind === 'ring' ? `RING ${f.ringsDone + 1} · ${Math.round(dist)} m`
                                  : `RUNWAY 36 · ${Math.round(dist)} m`;
  const col = t.kind === 'ring' ? C.amber : C.green;
  if (p && p.x > 40 && p.x < W - 40 && p.y > 90 && p.y < H - 60) {
    // Diamond bracket around the target itself.
    const r = 30 + Math.sin(time * 4) * 4;
    ctx.strokeStyle = col; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y);
    ctx.closePath(); ctx.stroke();
    panel(ctx, p.x - 92, p.y + r + 8, 184, 30, 9);
    text(ctx, label, p.x, p.y + r + 23, 14, col, 'center', 800);
  } else {
    // Off-screen: edge arrow pointing the way, with distance.
    const rel = wrapAngle(bearingTo(f, t) - f.heading);
    const ax = W / 2 + Math.sin(rel) * (W * 0.34);
    const ay = H * 0.44 - Math.cos(rel) * (H * 0.26) + clamp((t.alt - f.alt) / 8, -70, 70);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(17, 14); ctx.lineTo(0, 5); ctx.lineTo(-17, 14);
    ctx.closePath(); ctx.fill(); ctx.restore();
    panel(ctx, ax - 92, ay + 26, 184, 30, 9);
    text(ctx, label, ax, ay + 41, 14, col, 'center', 800);
  }
  // Landing guidance once the rings are done and the strip is near.
  if (t.kind === 'runway' && dist < 2400) {
    const safe = CFG.safeLanding;
    const knots = f.speed * 1.944;
    const checks = [
      [`SPEED ${Math.round(knots)} kt`, f.speed >= safe.minSpeed && f.speed <= safe.maxSpeed],
      [`SINK ${Math.abs(Math.round(f.vspeed * 197))} fpm`, f.vspeed > -safe.maxSink],
      [`ALT ${Math.round(f.alt * 3.281)} ft`, true],
    ];
    const w = 430, x = W / 2 - w / 2, y = H - 122;
    panel(ctx, x, y, w, 46);
    text(ctx, 'LANDING', x + 16, y + 23, 13, C.green, 'left', 800);
    checks.forEach(([s, ok], i) => text(ctx, `${ok ? '✓' : '!'} ${s}`, x + 104 + i * 112, y + 23, 13,
                                        ok ? C.green : C.red, 'left', 800));
  }
}
function centreReticle(ctx, W, H, f) {
  const cx = W / 2, cy = H * 0.5;
  ctx.strokeStyle = 'rgba(201,242,255,0.9)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy); ctx.lineTo(cx - 24, cy);
  ctx.moveTo(cx + 24, cy); ctx.lineTo(cx + 44, cy);
  ctx.moveTo(cx, cy - 36); ctx.lineTo(cx, cy - 24);
  ctx.stroke();
  // Flight-path marker: where the velocity vector actually points.
  const fpmY = cy - (f.vspeed / Math.max(20, f.speed)) * 260 + f.pitch * 120;
  ctx.strokeStyle = C.green; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, clamp(fpmY, cy - 90, cy + 90), 9, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 22, clamp(fpmY, cy - 90, cy + 90)); ctx.lineTo(cx - 9, clamp(fpmY, cy - 90, cy + 90));
  ctx.moveTo(cx + 9, clamp(fpmY, cy - 90, cy + 90)); ctx.lineTo(cx + 22, clamp(fpmY, cy - 90, cy + 90));
  ctx.stroke();
}
export function drawHud(ctx, W, H, cam, f, time) {
  if (f.phase === 'title') return;
  compassTape(ctx, W, f);
  missionPanel(ctx, f);
  const knots = f.speed * 1.944, feet = f.alt * 3.281;
  tape(ctx, 16, H * 0.34, 92, 252, knots, 20, 'SPEED', 'KNOTS', f.speed < CFG.stallSpeed + 4);
  tape(ctx, W - 108, H * 0.34, 92, 252, feet, 200, 'ALTITUDE', 'FEET', false);
  // Vertical-speed readout under the altimeter.
  panel(ctx, W - 108, H * 0.34 + 262, 92, 40);
  text(ctx, `${f.vspeed >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(f.vspeed * 197))}`,
       W - 62, H * 0.34 + 276, 15, f.vspeed < -7 ? C.red : C.hud, 'center', 800);
  text(ctx, 'FT/MIN', W - 62, H * 0.34 + 294, 9, C.hudDim, 'center', 800);
  minimap(ctx, W, H, f);
  centreReticle(ctx, W, H, f);
  if (f.phase === 'flying' || f.phase === 'paused') targetCue(ctx, W, H, cam, f, time);
  // Controls reminder, bottom centre-left.
  panel(ctx, 16, H - 52, 452, 38);
  text(ctx, 'W/S throttle · A/D bank · ↑↓ pitch · Shift boost · Space brake · C cam',
       28, H - 33, 12.5, C.hudDim, 'left', 600);
  if (f.messageT > 0 && f.message) {
    const w = Math.max(360, f.message.length * 11.5);
    panel(ctx, W / 2 - w / 2, 104, w, 44);
    text(ctx, f.message, W / 2, 126, 18, C.amber, 'center', 800);
  }
  if (f.warn && f.phase === 'flying') {
    const blink = Math.sin(time * 7) > -0.2;
    if (blink) {
      const w = Math.max(330, f.warn.length * 12.5);
      ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 158, w, 42, 10);
      ctx.fillStyle = 'rgba(150,24,24,0.82)'; ctx.fill();
      ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, `⚠ ${f.warn}`, W / 2, 179, 17, '#ffffff', 'center', 800);
    }
  }
}
export { panel, text };
