// The aircraft itself: a detailed chase-view sport plane (fuselage, tapered
// wings with ailerons, tail feathers, canopy, prop blur, nav lights) and a
// cockpit interior with lit gauges for the C-key camera.
import { CFG, clamp } from './config.js';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255),
        b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}
export function drawAircraft(ctx, W, H, f, time) {
  if (f.camera !== 'chase') return;
  const cx = W / 2, cy = H * 0.67 - f.pitch * H * 0.16;
  const s = Math.min(W, H) / 1020;                // plane scale: ~400px span, ring stays visible
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.roll * 0.82);
  ctx.scale(s, s * (1 - Math.abs(f.pitch) * 0.12));
  // Soft contact shadow blob is drawn in the world; here: prop blur disc
  // peeking around the nose, ahead of the fuselage.
  const propR = 96;
  ctx.fillStyle = 'rgba(220,232,240,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -88, propR, propR * 0.34, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(240,248,252,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -88, propR, propR * 0.34, 0, 0, 7); ctx.stroke();
  for (let k = 0; k < 3; k++) {
    const a = f.propAngle + k * (Math.PI * 2 / 3);
    ctx.strokeStyle = 'rgba(60,70,80,0.55)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -88);
    ctx.lineTo(Math.cos(a) * propR * 0.96, -88 + Math.sin(a) * propR * 0.32); ctx.stroke();
  }
  // Main wing: tapered, slight dihedral, red tips, aileron hinge lines.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * 252, -34);                  // leading edge to tip
    ctx.lineTo(side * 258, -12);
    ctx.lineTo(side * 240, 16);                   // trailing edge
    ctx.lineTo(side * 30, 34);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -36, 0, 36);
    g.addColorStop(0, '#f4f7f9'); g.addColorStop(1, '#b9c8d2');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(40,60,80,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    // red tip cap
    ctx.beginPath();
    ctx.moveTo(side * 216, -29); ctx.lineTo(side * 252, -34);
    ctx.lineTo(side * 258, -12); ctx.lineTo(side * 222, 8);
    ctx.closePath(); ctx.fillStyle = '#d23b2e'; ctx.fill();
    // aileron + flap separations
    ctx.strokeStyle = 'rgba(40,60,80,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * 120, 22); ctx.lineTo(side * 228, 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 120, 22); ctx.lineTo(side * 118, 2); ctx.stroke();
    // registration stripe
    ctx.fillStyle = '#1d5f8a';
    ctx.fillRect(Math.min(side * 60, side * 150), -2, 90, 7);
  };
  wing(-1); wing(1);
  // Fuselage: teardrop from spinner (far) to tail (near), cheatline stripe.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#aebfc9'); body.addColorStop(0.42, '#ffffff');
  body.addColorStop(0.62, '#e8eff3'); body.addColorStop(1, '#93a9b6');
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -104, 38, -52, 34, 6);
  ctx.bezierCurveTo(30, 58, 18, 104, 7, 128);
  ctx.lineTo(-7, 128);
  ctx.bezierCurveTo(-18, 104, -30, 58, -34, 6);
  ctx.bezierCurveTo(-38, -52, -30, -104, 0, -118);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#d23b2e';
  ctx.beginPath();
  ctx.moveTo(-33, 18); ctx.quadraticCurveTo(0, 30, 33, 18);
  ctx.lineTo(30, 44); ctx.quadraticCurveTo(0, 56, -30, 44);
  ctx.closePath(); ctx.fill();
  // Canopy: tinted bubble with a sky reflection streak and frame rails.
  const canopy = ctx.createLinearGradient(-24, -78, 24, -8);
  canopy.addColorStop(0, '#bfe6f7'); canopy.addColorStop(0.5, '#3d7ea6');
  canopy.addColorStop(1, '#17394f');
  ctx.beginPath();
  ctx.moveTo(0, -84);
  ctx.bezierCurveTo(24, -76, 28, -38, 20, -6);
  ctx.quadraticCurveTo(0, 4, -20, -6);
  ctx.bezierCurveTo(-28, -38, -24, -76, 0, -84);
  ctx.closePath(); ctx.fillStyle = canopy; ctx.fill();
  ctx.strokeStyle = '#22303c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-9, -56, 6, 20, 0.35, 0, 7); ctx.fill();
  // Pilot helmet hint inside the canopy.
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(0, -34, 10, 0, 7); ctx.fill();
  ctx.fillStyle = '#22303c'; ctx.fillRect(-10, -38, 20, 5);
  // Spinner + exhausts.
  ctx.fillStyle = '#d23b2e'; ctx.beginPath(); ctx.ellipse(0, -112, 11, 13, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(90,90,90,0.7)';
  ctx.fillRect(-30, -78, 7, 16); ctx.fillRect(23, -78, 7, 16);
  // Tail: horizontal stabiliser, fin with flash, rudder hinge, tail wheel.
  ctx.beginPath();
  ctx.moveTo(-88, 104); ctx.lineTo(-16, 92); ctx.lineTo(16, 92); ctx.lineTo(88, 104);
  ctx.lineTo(84, 122); ctx.lineTo(-84, 122); ctx.closePath();
  ctx.fillStyle = '#e6edf1'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#d23b2e';
  ctx.fillRect(-88, 104, 20, 18); ctx.fillRect(68, 104, 20, 18);
  ctx.beginPath();
  ctx.moveTo(-4, 128); ctx.lineTo(-3, 66); ctx.quadraticCurveTo(0, 52, 9, 60);
  ctx.lineTo(16, 96); ctx.lineTo(10, 128); ctx.closePath();
  const fin = ctx.createLinearGradient(0, 52, 0, 128);
  fin.addColorStop(0, '#e2483a'); fin.addColorStop(1, '#b02a20');
  ctx.fillStyle = fin; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('AR-7', 4, 96);
  // Landing gear legs + spats, tucked under the wing roots.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#5a6a74'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(side * 44, 26); ctx.lineTo(side * 58, 58); ctx.stroke();
    ctx.fillStyle = '#2c343a';
    ctx.beginPath(); ctx.ellipse(side * 60, 66, 11, 15, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#cfd8dd';
    ctx.beginPath(); ctx.arc(side * 60, 66, 5, 0, 7); ctx.fill();
  }
  // Nav lights: red port, green starboard, white strobe on the tail.
  const glowDot = (x, y, col, r) => {
    const g2 = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
    g2.addColorStop(0, col); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  };
  glowDot(-256, -16, '#ff4444', 5);
  glowDot(256, -16, '#37e06a', 5);
  // Wingtip vortices streaming back in a hard bank.
  if (Math.abs(f.roll) > 0.45) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 254, -10);
      ctx.quadraticCurveTo(side * 262, 60, side * 246, 132); ctx.stroke();
    }
  }
  if (Math.sin(time * 6) > 0.86) glowDot(0, 130, '#ffffff', 6);
  ctx.restore();
}

function gauge(ctx, x, y, r, label, valueText, frac, col) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = '#101c26'; ctx.fill();
  ctx.strokeStyle = '#8fb6c9'; ctx.lineWidth = 2.5; ctx.stroke();
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI * 0.75 + k / 10 * Math.PI * 1.5;
    ctx.strokeStyle = k % 5 === 0 ? '#e8f6ff' : '#6d93a8';
    ctx.lineWidth = k % 5 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.74, y + Math.sin(na) * r * 0.74); ctx.stroke();
  ctx.fillStyle = '#e8f6ff'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#9fd0e8'; ctx.font = `700 ${Math.max(10, r * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText(label, x, y + r * 0.52);
  ctx.fillStyle = '#ffffff'; ctx.font = `800 ${Math.max(12, r * 0.42)}px system-ui, sans-serif`;
  ctx.fillText(valueText, x, y - r * 0.3);
}
export function drawCockpit(ctx, W, H, f) {
  if (f.camera !== 'cockpit') return;
  const knots = Math.round(f.speed * 1.944);
  const feet = Math.round(f.alt * 3.281);
  // Glareshield + panel across the bottom, pillars framing the view.
  const panelY = H * 0.74;
  ctx.fillStyle = '#16222d';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(W / 2, panelY - 34, W, panelY + 26);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#223443';
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26); ctx.quadraticCurveTo(W / 2, panelY - 34, W, panelY + 26);
  ctx.lineTo(W, panelY + 44); ctx.quadraticCurveTo(W / 2, panelY - 14, 0, panelY + 44);
  ctx.closePath(); ctx.fill();
  // Windscreen pillars + centre post.
  ctx.strokeStyle = '#16222d'; ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(16, W * 0.022);
  ctx.beginPath(); ctx.moveTo(W * 0.015, H * 0.82); ctx.lineTo(W * 0.14, -10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.985, H * 0.82); ctx.lineTo(W * 0.86, -10); ctx.stroke();
  ctx.lineWidth = Math.max(8, W * 0.01);
  ctx.beginPath(); ctx.moveTo(W / 2, panelY - 8); ctx.lineTo(W / 2, -10); ctx.stroke();
  // Nose cowling + prop blur ahead.
  ctx.fillStyle = '#d23b2e';
  ctx.beginPath(); ctx.ellipse(W / 2, panelY + 6, W * 0.085, H * 0.045, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(225,238,246,0.16)';
  ctx.beginPath(); ctx.ellipse(W / 2, panelY - H * 0.05, W * 0.13, H * 0.17, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(240,248,252,0.4)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(W / 2, panelY - H * 0.05, W * 0.13, H * 0.17, 0, 0, 7); ctx.stroke();
  // Six-pack of lit gauges.
  const r = Math.min(W, H) * 0.062, gy = panelY + H * 0.115;
  const gx = [0.30, 0.415, 0.53, 0.645, 0.76].map((t) => W * t);
  gauge(ctx, gx[0], gy, r, 'KNOTS', String(knots), knots / 180, '#ffd94d');
  gauge(ctx, gx[1], gy, r, 'ALT FT', String(feet), (feet % 1000) / 1000, '#7fd4ff');
  gauge(ctx, gx[2], gy, r, 'RPM x100', String(Math.round(6 + f.throttle * 22)), f.throttle, '#5df08a');
  gauge(ctx, gx[3], gy, r, 'FUEL', `${Math.round(f.fuel)}%`, f.fuel / 100, f.fuel < 18 ? '#ff5a5a' : '#ffc857');
  gauge(ctx, gx[4], gy, r, 'V/S', `${f.vspeed >= 0 ? '+' : ''}${Math.round(f.vspeed * 197)}`, 0.5 + f.vspeed / 30, '#c9a7ff');
  // Artificial horizon ball, left of the gauges.
  const hx = W * 0.155, hy = gy, hr = r * 1.18;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-f.roll);
  ctx.fillStyle = '#3a8fd0'; ctx.fillRect(-hr * 1.6, -hr * 1.6 + f.pitch * hr * 2.2, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#8a6a45'; ctx.fillRect(-hr * 1.6, f.pitch * hr * 2.2, hr * 3.2, hr * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-hr * 1.6, f.pitch * hr * 2.2); ctx.lineTo(hr * 1.6, f.pitch * hr * 2.2); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#8fb6c9'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx - hr * 0.55, hy); ctx.lineTo(hx - hr * 0.16, hy);
  ctx.moveTo(hx + hr * 0.16, hy); ctx.lineTo(hx + hr * 0.55, hy); ctx.stroke();
  ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(hx, hy, 4, 0, 7); ctx.fill();
  // Yoke, moving with the controls.
  const yx = W * 0.5 + f.roll * 26, yy = H * 0.965;
  ctx.strokeStyle = '#0d151d'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2, H + 6); ctx.lineTo(yx, yy); ctx.stroke();
  ctx.save(); ctx.translate(yx, yy - 8); ctx.rotate(f.roll * 0.7);
  ctx.strokeStyle = '#0d151d'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.arc(0, 0, 52, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  ctx.restore();
  // Throttle quadrant.
  const tx = W * 0.905, ty = panelY + H * 0.06;
  ctx.fillStyle = '#0d151d'; ctx.fillRect(tx - 16, ty, 32, H * 0.15);
  ctx.fillStyle = '#ffc857';
  ctx.fillRect(tx - 22, ty + (1 - f.throttle) * H * 0.13, 44, 12);
  ctx.fillStyle = '#9fd0e8'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('THR', tx, ty - 8);
  void shade; void CFG;
}
