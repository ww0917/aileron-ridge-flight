// Keyboard + mouse controls. Polled state for held keys, a queue for
// one-shot actions (pause, camera, restart, mute, start).
export function createInput(canvas) {
  const keys = new Set();
  const actions = [];
  const mouse = { down: false, x: 0, y: 0, cx: 0, cy: 0 };
  const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown',
    'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']);
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyC') actions.push('camera');
    if (e.code === 'KeyP' || e.code === 'Escape') actions.push('pause');
    if (e.code === 'KeyR') actions.push('restart');
    if (e.code === 'KeyM') actions.push('mute');
    if (e.code === 'Enter' || e.code === 'Space') actions.push('confirm');
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => {
    mouse.down = true; mouse.cx = e.clientX; mouse.cy = e.clientY;
    mouse.x = 0; mouse.y = 0; actions.push('confirm');
  });
  window.addEventListener('pointerup', () => { mouse.down = false; mouse.x = 0; mouse.y = 0; });
  window.addEventListener('pointermove', (e) => {
    if (!mouse.down) return;
    mouse.x = Math.max(-1, Math.min(1, (e.clientX - mouse.cx) / 180));
    mouse.y = Math.max(-1, Math.min(1, (e.clientY - mouse.cy) / 180));
  });
  return {
    poll() {
      const has = (...codes) => codes.some((c) => keys.has(c));
      return {
        throttleUp: has('KeyW'),
        throttleDown: has('KeyS'),
        roll: (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0),
        pitch: (has('ArrowUp') ? 1 : 0) - (has('ArrowDown') ? 1 : 0),
        boost: has('ShiftLeft', 'ShiftRight'),
        brake: has('Space'),
        mouseSteer: mouse.down,
        mouseX: mouse.x, mouseY: mouse.y,
      };
    },
    drainActions() { return actions.splice(0, actions.length); },
  };
}
