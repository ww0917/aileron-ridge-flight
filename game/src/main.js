// Aileron Ridge — ring-run flight. Boot, game loop, and the title / pause /
// win / lose overlays. The valley, physics, rendering, HUD, input and audio
// each live in their own module; this file only conducts.
import { CFG, clamp, fmtTime } from './config.js';
import { newFlight, stepFlight } from './flight.js';
import { makeCamera, drawScene } from './render.js';
import { drawAircraft, drawCockpit } from './aircraft.js';
import { drawHud, panel, text } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;
const shot = params.get('shot');
let W = 1280, H = 800, dpr = 1;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
window.addEventListener('resize', resize);
resize();

let flight = newFlight(seed);
const shotMode = shot ? applyShot(flight, shot) : false;
const input = createInput(canvas);
const audio = createAudio();
let announced = '';

function restart() {
  const muted = flight.muted;
  flight = newFlight(seed);
  flight.muted = muted;
  flight.phase = 'flying';
  flight.message = 'RING 1 · Valley Gate — follow the gold beacon';
  flight.messageT = 3.4;
  announced = '';
}
function handleActions() {
  for (const action of input.drainActions()) {
    audio.unlock();
    if (action === 'mute') {
      flight.muted = !flight.muted;
      audio.setMuted(flight.muted);
    } else if (action === 'camera' && flight.phase === 'flying') {
      flight.camera = flight.camera === 'chase' ? 'cockpit' : 'chase';
      audio.event('click');
    } else if (action === 'pause') {
      if (flight.phase === 'flying') flight.phase = 'paused';
      else if (flight.phase === 'paused') flight.phase = 'flying';
    } else if (action === 'restart') {
      if (flight.phase !== 'title') restart();
    } else if (action === 'confirm') {
      if (flight.phase === 'title') {
        flight.phase = 'flying';
        flight.message = 'RING 1 · Valley Gate — follow the gold beacon';
        flight.messageT = 3.4;
        audio.event('click');
      } else if (flight.phase === 'won' || flight.phase === 'lost') restart();
      else if (flight.phase === 'paused') flight.phase = 'flying';
    }
  }
}

function drawTitle(time) {
  // The live valley drifts behind the title: a slow orbit over the strip.
  const w = Math.min(680, W - 48), h = Math.min(560, H - 40);
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  text(ctx, '✈', W / 2, y + 52, 40, CFG.colors.amber, 'center', 800);
  text(ctx, CFG.title, W / 2, y + 104, 52, '#ffffff', 'center', 900);
  text(ctx, 'R I N G - R U N   F L I G H T', W / 2, y + 142, 17, CFG.colors.amber, 'center', 800);
  const lines = [
    'Thread 8 glowing rings over the valley — river, lake, ridge and',
    'villages — then bring her home to Runway 36 before the clock,',
    'the fuel gauge, or the terrain ends the flight.',
  ];
  lines.forEach((s, i) => text(ctx, s, W / 2, y + 182 + i * 26, 16.5, CFG.colors.hud, 'center', 600));
  const controls = [
    ['W / S', 'throttle up / down'], ['A / D or ← →', 'bank & turn'],
    ['↑ / ↓', 'climb / descend'], ['Shift / Space', 'boost / air-brake'],
    ['C', 'chase ⇄ cockpit camera'], ['P · R · M', 'pause · restart · mute'],
    ['Mouse drag', 'steer (optional)'],
  ];
  controls.forEach(([k, v], i) => {
    const cy = y + 282 + i * 27;
    text(ctx, k, W / 2 - 24, cy, 15, CFG.colors.amber, 'right', 800);
    text(ctx, v, W / 2 + 2, cy, 15, CFG.colors.hud, 'left', 600);
  });
  const pulse = 0.72 + Math.sin(time * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  PRESS ENTER OR CLICK TO TAKE OFF', W / 2, y + h - 34, 19, CFG.colors.green, 'center', 900);
  ctx.globalAlpha = 1;
}
function drawEnd() {
  const won = flight.phase === 'won';
  const w = Math.min(560, W - 48), h = 470;
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  ctx.fillStyle = 'rgba(6,18,28,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, x, y, w, h, 20);
  text(ctx, won ? '🏆 MISSION COMPLETE' : '💥 FLIGHT OVER', W / 2, y + 56, 36,
       won ? CFG.colors.green : CFG.colors.red, 'center', 900);
  // Wrap the end reason to two lines at most.
  const words = flight.endReason.split(' ');
  const lines = [''];
  for (const word of words) {
    if ((lines[lines.length - 1] + ' ' + word).length > 52) lines.push(word);
    else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + word).trim();
  }
  lines.slice(0, 2).forEach((s, i) =>
    text(ctx, s, W / 2, y + 102 + i * 26, 16, CFG.colors.hud, 'center', 600));
  const p = flight.scoreParts ?? { rings: 0, time: 0, fuel: 0, landing: 0, total: 0 };
  const rows = [
    [`Rings threaded  ${flight.ringsDone}/8`, p.rings],
    [`Time bonus  (${fmtTime(flight.timeLeft)} left)`, p.time],
    [`Fuel remaining  ${Math.round(flight.fuel)}%`, p.fuel],
    [`Landing  ${flight.landingQuality || '—'}`, p.landing],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 176 + i * 40;
    text(ctx, label, x + 56, ry, 17, CFG.colors.hud, 'left', 600);
    text(ctx, String(value), x + w - 56, ry, 17, '#ffffff', 'right', 800);
    ctx.strokeStyle = 'rgba(140,220,255,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 56, ry + 19); ctx.lineTo(x + w - 56, ry + 19); ctx.stroke();
  });
  text(ctx, 'TOTAL SCORE', x + 56, y + 356, 19, CFG.colors.amber, 'left', 900);
  text(ctx, String(p.total), x + w - 56, y + 356, 30, CFG.colors.amber, 'right', 900);
  text(ctx, `Hull ${Math.round(flight.hull)}% · Flight time ${fmtTime(flight.elapsed)}`,
       W / 2, y + 396, 14, CFG.colors.hudDim, 'center', 600);
  text(ctx, 'ENTER / CLICK — FLY AGAIN      R — RESTART', W / 2, y + h - 30, 15,
       CFG.colors.green, 'center', 800);
}
function drawPaused() {
  ctx.fillStyle = 'rgba(6,18,28,0.5)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 230, H / 2 - 110, 460, 220, 18);
  text(ctx, '⏸ PAUSED', W / 2, H / 2 - 56, 34, '#ffffff', 'center', 900);
  text(ctx, 'P or Enter — resume', W / 2, H / 2 + 2, 17, CFG.colors.hud, 'center', 600);
  text(ctx, 'R — restart · C — camera · M — mute', W / 2, H / 2 + 36, 15, CFG.colors.hudDim, 'center', 600);
  text(ctx, `Rings ${flight.ringsDone}/8 · ${fmtTime(flight.timeLeft)} left · Fuel ${Math.round(flight.fuel)}%`,
       W / 2, H / 2 + 72, 15, CFG.colors.amber, 'center', 700);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const time = shotMode ? 2.35 : now / 1000;
  if (!shotMode) {
    handleActions();
    if (flight.phase === 'title') {
      // Attract mode: gentle banked orbit so the title sits over live scenery.
      flight.heading += dt * 0.045;
      flight.roll = Math.sin(now / 2600) * 0.16;
      flight.pitch = 0.03;
      flight.propAngle += dt * 22;
      flight.x = Math.sin(flight.heading) * -1400;
      flight.y = -900 + Math.cos(flight.heading) * -1400;
      flight.alt = 330 + Math.sin(now / 3400) * 26;
    } else if (flight.phase === 'flying') {
      const events = stepFlight(flight, input.poll(), dt);
      for (const e of events) audio.event(e);
    }
    audio.update(flight);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cam = makeCamera(flight, W, H);
  drawScene(ctx, cam, flight, time);
  drawAircraft(ctx, W, H, flight, time);
  drawCockpit(ctx, W, H, flight);
  drawHud(ctx, W, H, cam, flight, time);
  if (flight.phase === 'title') drawTitle(time);
  else if (flight.phase === 'paused') drawPaused();
  else if (flight.phase === 'won' || flight.phase === 'lost') drawEnd();
  if (flight.muted) text(ctx, '🔇 MUTED (M)', W - 24, 30, 14, CFG.colors.hudDim, 'right', 800);
  const summary = `${flight.phase} rings ${flight.ringsDone}/8 fuel ${Math.round(flight.fuel)} time ${fmtTime(flight.timeLeft)}`;
  if (summary !== announced) { announced = summary; status.textContent = summary; }
}
requestAnimationFrame(frame);
