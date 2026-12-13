// Pointer + keyboard input, translated into stage coordinates (1280x800)
// and semantic key actions. main.js owns what any of it means.

import { STAGE_W, STAGE_H } from './render.js';

// Fit the stage into the window, letterboxed; returns the transform main.js
// applies before rendering and input uses to invert pointer positions.
export function stageTransform(canvas) {
  const scale = Math.min(canvas.width / STAGE_W, canvas.height / STAGE_H);
  return {
    scale,
    ox: (canvas.width - STAGE_W * scale) / 2,
    oy: (canvas.height - STAGE_H * scale) / 2,
  };
}

export function attachInput(canvas, handlers) {
  const toStage = (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    const t = stageTransform(canvas);
    return { x: (px - t.ox) / t.scale, y: (py - t.oy) / t.scale };
  };

  canvas.addEventListener('pointermove', (e) => handlers.onMove(toStage(e)));
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus();
    handlers.onDown(toStage(e));
  });
  canvas.addEventListener('pointerleave', () => handlers.onLeave());

  window.addEventListener('keydown', (e) => {
    const key = e.key;
    const lower = key.toLowerCase();
    const dirs = {
      arrowup: [0, -1], w: [0, -1],
      arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0],
      arrowright: [1, 0], d: [1, 0],
    };
    if (dirs[lower]) {
      e.preventDefault();
      handlers.onCursor(dirs[lower][0], dirs[lower][1]);
    } else if (key === 'Enter') {
      e.preventDefault();
      handlers.onConfirm();
    } else if (key === 'Escape') {
      handlers.onCancel();
    } else if (key === ' ') {
      e.preventDefault();
      handlers.onWait();
    } else if (key === 'Tab') {
      e.preventDefault();
      handlers.onCycle(e.shiftKey ? -1 : 1);
    } else if (['1', '2', '3', '4'].includes(key)) {
      handlers.onActionKey(Number(key));
    } else if (lower === 'm') {
      handlers.onMute();
    } else if (lower === 'h') {
      handlers.onHelp();
    }
  });
}
