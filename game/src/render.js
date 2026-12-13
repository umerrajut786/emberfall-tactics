// Rendering: isometric board, terrain art, units, HUD panels and overlays.
// Everything is drawn on one canvas in a 1280x800 virtual stage; main.js
// scales it to the window. Clickable rects are registered into view.buttons
// each frame for main.js to hit-test.

import { COLS, ROWS, TILE_W, TILE_H, BOARD_OX, BOARD_OY, TERRAIN, DIFFICULTIES } from './config.js';
import { terrainChar, terrainAt, unitAt, alive, damagePreview } from './rules.js';
import { currentUnit, upcoming } from './state.js';
import { drawUnit } from './sprites.js';
import { tileHash } from './random.js';

export const STAGE_W = 1280;
export const STAGE_H = 800;
const PANEL_X = 950;

export function tileToScreen(x, y, state = null) {
  const h = state ? terrainAt(state, x, y).height : 0;
  return {
    x: BOARD_OX + (x - y) * (TILE_W / 2),
    y: BOARD_OY + (x + y) * (TILE_H / 2) - h,
  };
}

// Inverse iso projection: nearest tile centre within the diamond wins.
export function screenToTile(px, py, state) {
  let best = null, bestD = Infinity;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = tileToScreen(x, y, state);
      const d = Math.abs(px - c.x) / (TILE_W / 2) + Math.abs(py - c.y) / (TILE_H / 2);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return bestD <= 1.15 ? best : null;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function diamond(ctx, cx, cy, w = TILE_W, h = TILE_H) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

const TERRAIN_STYLE = {
  '.': ['#7fae4c', '#67913a', '#4c6e2a'],
  'F': ['#4e7d3a', '#3c6530', '#2c4d24'],
  'H': ['#b09a68', '#97814f', '#6f5c36'],
  'W': ['#3d7ea6', '#2f6488', '#1e4763'],
  'R': ['#9a958c', '#7e7a72', '#5c5952'],
  '=': ['#a97c50', '#8a6238', '#64451f'],
};

export function render(ctx, view) {
  const { state, time } = view;
  view.buttons = [];
  drawBackdrop(ctx, time, state.seed);
  drawBoard(ctx, view);
  drawUnits(ctx, view);
  drawEffects(ctx, view);
  if (view.screen === 'battle') {
    drawTopBar(ctx, view);
    drawPanel(ctx, view);
    drawHintBar(ctx, view);
  }
  if (view.banner && time < view.banner.until) drawBanner(ctx, view);
  if (view.screen === 'title') drawTitle(ctx, view);
  if (view.screen === 'over') drawGameOver(ctx, view);
  if (view.showHelp) drawHelp(ctx, view);
  // Vignette last, over everything but the pointer.
  const v = ctx.createRadialGradient(640, 400, 420, 640, 400, 880);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(5,4,18,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
}

function drawBackdrop(ctx, time, seed) {
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  sky.addColorStop(0, '#1b2340');
  sky.addColorStop(0.45, '#3a3358');
  sky.addColorStop(0.72, '#6b4a52');
  sky.addColorStop(1, '#2a2135');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  // Low ember sun.
  const sun = ctx.createRadialGradient(180, 120, 8, 180, 120, 190);
  sun.addColorStop(0, 'rgba(255,190,110,0.95)');
  sun.addColorStop(0.25, 'rgba(255,130,70,0.55)');
  sun.addColorStop(1, 'rgba(255,110,60,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 560, 420);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(180, 120, 30, 0, Math.PI * 2); ctx.fill();
  // Distant ridge silhouettes.
  for (const [base, amp, col] of [[300, 90, '#2c2a4a'], [380, 70, '#241f3d']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, STAGE_H);
    for (let x = 0; x <= STAGE_W; x += 64) {
      const y = base - tileHash(seed, x / 64, base) * amp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(STAGE_W, STAGE_H);
    ctx.closePath();
    ctx.fill();
  }
  // Drifting embers.
  ctx.fillStyle = 'rgba(255,170,90,0.8)';
  for (let i = 0; i < 42; i++) {
    const hx = tileHash(seed, i, 3), hy = tileHash(seed, i, 9);
    const x = (hx * STAGE_W + time * (9 + hx * 16)) % STAGE_W;
    const y = (hy * STAGE_H - time * (7 + hy * 12)) % STAGE_H;
    const yy = y < 0 ? y + STAGE_H : y;
    const r = 0.9 + hx * 1.9;
    ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(time * 1.7 + i));
    ctx.beginPath(); ctx.arc(x, yy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBoard(ctx, view) {
  const { state, time } = view;
  // Island base under the whole board.
  const corners = [tileToScreen(0, 0), tileToScreen(COLS - 1, 0),
    tileToScreen(COLS - 1, ROWS - 1), tileToScreen(0, ROWS - 1)];
  ctx.fillStyle = 'rgba(16,12,28,0.55)';
  ctx.beginPath();
  ctx.ellipse(468, 452, 468, 252, 0, 0, Math.PI * 2);
  ctx.fill();
  void corners;

  const order = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) order.push({ x, y });
  order.sort((a, b) => (a.x + a.y) - (b.x + b.y));

  for (const { x, y } of order) drawTile(ctx, view, x, y);
  drawHighlights(ctx, view);
  // Decor after highlights so trees stand over range tint, before units.
  for (const { x, y } of order) drawDecor(ctx, view, x, y);
  void time;
}

function drawTile(ctx, view, x, y) {
  const { state, time } = view;
  const ch = terrainChar(state, x, y);
  const style = TERRAIN_STYLE[ch] ?? TERRAIN_STYLE['.'];
  const c = tileToScreen(x, y, state);
  const depth = 16 + TERRAIN[ch].height;
  const vary = tileHash(state.seed, x, y, 1) * 0.14 - 0.07;

  // Side faces (south-west dark, south-east mid) give the board its thickness.
  ctx.fillStyle = style[2];
  ctx.beginPath();
  ctx.moveTo(c.x - TILE_W / 2, c.y);
  ctx.lineTo(c.x, c.y + TILE_H / 2);
  ctx.lineTo(c.x, c.y + TILE_H / 2 + depth);
  ctx.lineTo(c.x - TILE_W / 2, c.y + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(style[2], 18);
  ctx.beginPath();
  ctx.moveTo(c.x + TILE_W / 2, c.y);
  ctx.lineTo(c.x, c.y + TILE_H / 2);
  ctx.lineTo(c.x, c.y + TILE_H / 2 + depth);
  ctx.lineTo(c.x + TILE_W / 2, c.y + depth);
  ctx.closePath(); ctx.fill();

  // Top face with a soft gradient and per-tile variation.
  const g = ctx.createLinearGradient(c.x, c.y - TILE_H / 2, c.x, c.y + TILE_H / 2);
  g.addColorStop(0, shade(style[0], vary * 160));
  g.addColorStop(1, shade(style[1], vary * 160));
  diamond(ctx, c.x, c.y);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,26,18,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Inner sheen.
  diamond(ctx, c.x, c.y - 1, TILE_W - 10, TILE_H - 6);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.stroke();

  if (ch === 'W') {
    // Animated ripples.
    ctx.strokeStyle = 'rgba(190,230,255,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 2; i++) {
      const ph = (time * 0.7 + tileHash(state.seed, x, y, i + 4)) % 1;
      ctx.globalAlpha = 0.65 * (1 - ph);
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 6 + ph * 26, 3 + ph * 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (ch === '=') {
    ctx.strokeStyle = 'rgba(70,45,20,0.65)';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(c.x + i * 9 - 16, c.y - i * 4.5 + 8);
      ctx.lineTo(c.x + i * 9 + 16, c.y - i * 4.5 - 8);
      ctx.stroke();
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = 'rgba(255,240,200,0.20)';
    diamond(ctx, c.x, c.y - 3, TILE_W - 26, TILE_H - 14);
    ctx.fill();
  }
  if (ch === 'R') {
    ctx.strokeStyle = 'rgba(60,58,52,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c.x - 22, c.y + 4); ctx.lineTo(c.x - 4, c.y - 5); ctx.lineTo(c.x + 14, c.y + 3);
    ctx.stroke();
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 255) + amt), b = clamp((n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

function drawHighlights(ctx, view) {
  const { state, time, mode } = view;
  const pulse = 0.72 + Math.sin(time * 5) * 0.28;
  const fill = (tiles, color, alpha) => {
    if (!tiles) return;
    for (const t of tiles) {
      const c = tileToScreen(t.x, t.y, state);
      diamond(ctx, c.x, c.y, TILE_W - 4, TILE_H - 3);
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha * pulse;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  };
  if (view.screen === 'battle') {
    fill(view.moveTiles, '#38bdf8', 0.34);
    fill(view.attackTiles, '#f87171', 0.26);
    fill(view.abilityTiles, '#c084fc', 0.30);
    // Path preview dots toward the hovered move tile.
    if (view.pathPreview && view.pathPreview.length > 1) {
      ctx.fillStyle = '#e0f2fe';
      for (const p of view.pathPreview.slice(1)) {
        const c = tileToScreen(p.x, p.y, state);
        ctx.beginPath(); ctx.arc(c.x, c.y, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
    // Blast footprint preview for tile abilities.
    if (view.blastPreview) {
      for (const t of view.blastPreview) {
        const c = tileToScreen(t.x, t.y, state);
        diamond(ctx, c.x, c.y, TILE_W - 6, TILE_H - 4);
        ctx.fillStyle = 'rgba(249,115,22,0.5)';
        ctx.fill();
        ctx.strokeStyle = '#ffedd5'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    // Hover / keyboard cursor.
    const focus = view.hover ?? view.cursor;
    if (focus) {
      const c = tileToScreen(focus.x, focus.y, state);
      diamond(ctx, c.x, c.y, TILE_W - 2, TILE_H - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    if (view.cursor && view.hover
      && (view.cursor.x !== view.hover.x || view.cursor.y !== view.hover.y)) {
      const c = tileToScreen(view.cursor.x, view.cursor.y, state);
      diamond(ctx, c.x, c.y, TILE_W - 8, TILE_H - 5);
      ctx.strokeStyle = 'rgba(253,224,71,0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  void mode;
}

function drawDecor(ctx, view, x, y) {
  const { state, time } = view;
  const ch = terrainChar(state, x, y);
  const c = tileToScreen(x, y, state);
  const h1 = tileHash(state.seed, x, y, 11);
  const h2 = tileHash(state.seed, x, y, 12);
  const occupied = unitAt(state, x, y);

  if (ch === 'F') {
    const trees = occupied ? 2 : 3;
    const spots = [[-20, 2], [16, -4], [2, 8], [-6, -9]];
    for (let i = 0; i < trees; i++) {
      const [ox, oy] = spots[(i + Math.floor(h1 * 2)) % spots.length];
      drawTree(ctx, c.x + ox, c.y + oy, 0.85 + h2 * 0.4, time, x * 3 + y + i);
    }
  } else if (ch === '.') {
    // Grass tufts and the odd ember-flower.
    ctx.strokeStyle = 'rgba(46,90,34,0.8)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = c.x + (tileHash(state.seed, x, y, 20 + i) - 0.5) * 52;
      const gy = c.y + (tileHash(state.seed, x, y, 30 + i) - 0.5) * 20;
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 2.5, gy - 6);
      ctx.moveTo(gx, gy); ctx.lineTo(gx + 0.5, gy - 7.5);
      ctx.moveTo(gx, gy); ctx.lineTo(gx + 3, gy - 5.5);
      ctx.stroke();
    }
    if (h1 > 0.72) {
      ctx.fillStyle = '#ffb347';
      const fx = c.x + (h2 - 0.5) * 40, fy = c.y + (h1 - 0.5) * 16;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(fx + Math.cos(i * 1.256) * 3, fy + Math.sin(i * 1.256) * 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === 'H') {
    drawRock(ctx, c.x - 18 + h1 * 10, c.y + 4, 9 + h2 * 6);
    if (h2 > 0.45) drawRock(ctx, c.x + 20, c.y - 2, 6 + h1 * 5);
  } else if (ch === 'R') {
    // Broken pillar and rubble.
    const px = c.x - 16, py = c.y + 2;
    ctx.fillStyle = '#b8b2a6';
    ctx.fillRect(px - 5, py - 30, 10, 30);
    ctx.fillStyle = '#8f8a7e';
    ctx.fillRect(px - 7, py - 34, 14, 5);
    ctx.fillRect(px - 7, py - 3, 14, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(px + 1, py - 30, 4, 30);
    drawRock(ctx, c.x + 18, c.y + 6, 7);
    drawRock(ctx, c.x + 8, c.y + 10, 5);
  } else if (ch === 'W' && h1 > 0.6) {
    // Reeds at the bank.
    ctx.strokeStyle = 'rgba(74,140,90,0.9)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      const rx = c.x - 24 + i * 5 + h2 * 8;
      ctx.beginPath();
      ctx.moveTo(rx, c.y + 8);
      ctx.quadraticCurveTo(rx + Math.sin(time * 1.4 + i) * 2, c.y - 4, rx + 2, c.y - 13);
      ctx.stroke();
    }
  }
}

function drawTree(ctx, x, y, s, time, phase) {
  const sway = Math.sin(time * 1.3 + phase) * 1.6;
  ctx.fillStyle = 'rgba(10,20,10,0.30)';
  ctx.beginPath(); ctx.ellipse(x, y + 2, 13 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(x - 2.2 * s, y - 12 * s, 4.4 * s, 13 * s);
  const layers = [[19, -14, '#2f6b33'], [15, -26, '#3a8040'], [10.5, -37, '#4c9a4e']];
  for (const [w, top, col] of layers) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - w * s, y + top * s + 12 * s);
    ctx.quadraticCurveTo(x + sway, y + (top - 13) * s, x + w * s, y + top * s + 12 * s);
    ctx.quadraticCurveTo(x, y + (top + 17) * s, x - w * s, y + top * s + 12 * s);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,180,90,0.85)';
  ctx.beginPath(); ctx.arc(x + sway * 0.6 + 5 * s, y - 30 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
}

function drawRock(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(20,18,24,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 2, s, s * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8d8a94';
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.lineTo(x - s * 0.45, y - s * 0.85);
  ctx.lineTo(x + s * 0.35, y - s * 1.05);
  ctx.lineTo(x + s, y - s * 0.3);
  ctx.lineTo(x + s * 0.7, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.45, y - s * 0.85);
  ctx.lineTo(x + s * 0.35, y - s * 1.05);
  ctx.lineTo(x + s * 0.2, y - s * 0.4);
  ctx.lineTo(x - s * 0.2, y - s * 0.35);
  ctx.closePath(); ctx.fill();
}

function drawUnits(ctx, view) {
  const { state, time } = view;
  const cur = currentUnit(state);
  const units = alive(state).slice().sort((a, b) => (a.x + a.y) - (b.x + b.y));
  for (const unit of units) {
    const c = tileToScreen(unit.x, unit.y, state);
    const cx = c.x + (unit.px || 0);
    const cy = c.y + 8 + (unit.py || 0);
    const isCur = cur && unit.id === cur.id && view.screen === 'battle';
    const isInspect = view.inspect && unit.id === view.inspect.id;
    const targetable = view.targetIds && view.targetIds.has(unit.id);

    // Team / status ring on the tile.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.5);
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.strokeStyle = unit.team === 'player' ? 'rgba(56,224,200,0.85)' : 'rgba(248,80,80,0.8)';
    ctx.lineWidth = isCur ? 4.5 : 3;
    if (isCur) ctx.setLineDash([10, 7]), ctx.lineDashOffset = -time * 26;
    ctx.stroke();
    ctx.restore();

    if (targetable) {
      const pulse = 1 + Math.sin(time * 7) * 0.12;
      ctx.save();
      ctx.translate(cx, cy - 34);
      ctx.strokeStyle = view.mode === 'ability' && cur?.ability.kind === 'heal' ? '#4ade80' : '#ff4d4d';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, 30 * pulse, 0, Math.PI * 2); ctx.stroke();
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        ctx.beginPath();
        ctx.moveTo(dx * 34 * pulse, dy * 34 * pulse);
        ctx.lineTo(dx * 42 * pulse, dy * 42 * pulse);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (isCur) {
      // Bouncing chevron over the active unit.
      const by = cy - 92 + Math.sin(time * 5) * 4;
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = 'rgba(90,55,0,0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 10, by); ctx.lineTo(cx + 10, by); ctx.lineTo(cx, by + 13);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    const dimmed = view.screen === 'battle' && unit.team === 'player'
      && !isCur && state.queue.slice(0, state.turnPos).includes(unit.id);
    drawUnit(ctx, unit, cx, cy, unit.cls === 'brute' ? 1.18 : 1, time, {
      alpha: dimmed ? 0.72 : 1,
      swing: view.swing && view.swing.id === unit.id ? view.swing.t : 0,
    });
    if (isInspect && !isCur) {
      ctx.fillStyle = 'rgba(8,10,22,0.78)';
      const label = `${unit.name} · ${unit.title}`;
      ctx.font = '600 13px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 16;
      rr(ctx, cx - w / 2, cy - 108, w, 22, 7); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy - 96.5);
    }
  }
  drawPreview(ctx, view);
}

function drawPreview(ctx, view) {
  const p = view.preview;
  if (!p || view.screen !== 'battle') return;
  const c = tileToScreen(p.defender.x, p.defender.y, view.state);
  const lines = p.heal
    ? [`Mend ${p.defender.name}`, `+${p.amount} HP`]
    : [`${p.attacker.name} → ${p.defender.name}`,
       `${p.dmg} dmg · ${p.hit}% hit${p.lethal ? ' · LETHAL' : ''}`,
       p.counter ? `counter ${p.counter} dmg` : 'no counter'];
  ctx.font = '600 13px system-ui, sans-serif';
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 22;
  const h = lines.length * 18 + 12;
  const x = Math.min(PANEL_X - w - 8, Math.max(8, c.x - w / 2));
  const y = Math.max(62, c.y - 150);
  ctx.fillStyle = 'rgba(10,12,26,0.92)';
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = p.heal ? '#4ade80' : p.lethal ? '#ff4d4d' : '#ffd166';
  ctx.lineWidth = 1.8; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? '#ffffff' : i === 1 ? (p.heal ? '#86efac' : '#ffd166') : '#cbd5e1';
    ctx.font = i === 0 ? '700 13.5px system-ui, sans-serif' : '600 13px system-ui, sans-serif';
    ctx.fillText(line, x + w / 2, y + 16 + i * 18);
  });
}

function drawEffects(ctx, view) {
  const { time } = view;
  for (const p of view.particles ?? []) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const pr of view.projectiles ?? []) {
    const t = Math.min(1, pr.age / pr.dur);
    const x = pr.x1 + (pr.x2 - pr.x1) * t;
    const y = pr.y1 + (pr.y2 - pr.y1) * t - Math.sin(t * Math.PI) * pr.arc;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(pr.y2 - pr.y1, pr.x2 - pr.x1));
    if (pr.kind === 'arrow') {
      ctx.strokeStyle = '#e7d8b0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#f4f8ff';
      ctx.beginPath(); ctx.moveTo(11, -3.4); ctx.lineTo(18, 0); ctx.lineTo(11, 3.4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f87171';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -4); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4);
      ctx.closePath(); ctx.fill();
    } else {
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 17);
      g.addColorStop(0, '#fff7d6'); g.addColorStop(0.4, '#fb923c'); g.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  for (const f of view.floaters ?? []) {
    const t = f.age / f.life;
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.font = `800 ${f.size ?? 24}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,8,20,0.85)';
    const y = f.y - t * 46;
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
  void time;
}

// ---- HUD -----------------------------------------------------------------

function panelBox(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(13,16,34,0.88)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.35)';
  ctx.lineWidth = 1.4; ctx.stroke();
}

function button(ctx, view, id, x, y, w, h, label, opts = {}) {
  const hovered = view.mouse && view.mouse.x >= x && view.mouse.x <= x + w
    && view.mouse.y >= y && view.mouse.y <= y + h;
  const disabled = !!opts.disabled;
  const active = !!opts.active;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (disabled) { g.addColorStop(0, '#2b3048'); g.addColorStop(1, '#22263c'); }
  else if (active) { g.addColorStop(0, '#b45309'); g.addColorStop(1, '#92400e'); }
  else if (hovered) { g.addColorStop(0, '#47507a'); g.addColorStop(1, '#353d63'); }
  else { g.addColorStop(0, '#39406a'); g.addColorStop(1, '#2b3157'); }
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = active ? '#ffd166' : 'rgba(180,195,255,0.4)';
  ctx.lineWidth = active ? 2 : 1.2; ctx.stroke();
  ctx.fillStyle = disabled ? '#7d86a8' : '#ffffff';
  ctx.font = `700 ${opts.fontSize ?? 15}px system-ui, sans-serif`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, opts.align === 'left' ? x + 14 : x + w / 2,
    y + h / 2 - (opts.sub ? 8 : 0));
  if (opts.sub) {
    ctx.font = '500 11.5px system-ui, sans-serif';
    ctx.fillStyle = disabled ? '#646d8f' : '#c3cbec';
    ctx.fillText(opts.sub, opts.align === 'left' ? x + 14 : x + w / 2, y + h / 2 + 11);
  }
  if (opts.key) {
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,209,102,0.95)';
    ctx.textAlign = 'right';
    ctx.fillText(opts.key, x + w - 10, y + h / 2);
  }
  view.buttons.push({ id, x, y, w, h, disabled });
}

function drawTopBar(ctx, view) {
  const { state } = view;
  ctx.fillStyle = 'rgba(10,12,28,0.88)';
  ctx.fillRect(0, 0, STAGE_W, 54);
  ctx.fillStyle = 'rgba(255,209,102,0.5)';
  ctx.fillRect(0, 54, STAGE_W, 1.6);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '800 21px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('EMBERFALL', 18, 22);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = '#aeb8dd';
  ctx.fillText('T A C T I C S', 19, 41);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(state.map.name, 196, 20);
  ctx.font = '500 12.5px system-ui, sans-serif';
  ctx.fillStyle = '#aeb8dd';
  ctx.fillText(state.map.objective, 196, 39);

  const foes = alive(state, 'enemy').length;
  const heroes = alive(state, 'player').length;
  ctx.textAlign = 'right';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Round ${state.round}`, 742, 20);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = '#7ef0d4';
  ctx.fillText(`Heroes ${heroes}`, 742, 39);
  ctx.fillStyle = '#ff9a9a';
  ctx.fillText(`Foes ${foes}`, 822, 39);
  ctx.fillStyle = '#aeb8dd';
  ctx.fillText(DIFFICULTIES[state.difficulty].label, 822, 20);

  button(ctx, view, 'help', 848, 10, 42, 34, '?', { fontSize: 17 });
  button(ctx, view, 'mute', 898, 10, 42, 34, view.muted ? '✕' : '♪', { fontSize: 16 });
}

function drawPanel(ctx, view) {
  const { state } = view;
  const x = PANEL_X, w = STAGE_W - PANEL_X - 16;
  panelBox(ctx, x, 66, w, 678);

  // Turn order.
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('TURN ORDER', x + 16, 86);
  ctx.font = '500 11.5px system-ui, sans-serif';
  ctx.fillStyle = '#93a0c9';
  ctx.textAlign = 'right';
  ctx.fillText('fastest acts first', x + w - 16, 86);
  const list = upcoming(state, 9);
  list.forEach((u, i) => {
    const y = 98 + i * 33;
    const isCur = i === 0 && view.screen === 'battle';
    if (isCur) {
      ctx.fillStyle = 'rgba(255,209,102,0.20)';
      rr(ctx, x + 8, y, w - 16, 30, 8); ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.fillStyle = u.team === 'player' ? '#2dd4bf' : '#f87171';
    ctx.fillRect(x + 12, y + 4, 3.5, 22);
    // Portrait chip.
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.arc(x + 34, y + 15, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(u.glyph, x + 34, y + 15.5);
    ctx.textAlign = 'left';
    ctx.font = isCur ? '800 14px system-ui, sans-serif' : '600 13.5px system-ui, sans-serif';
    ctx.fillStyle = isCur ? '#ffffff' : '#dbe2fb';
    ctx.fillText(u.name, x + 54, y + 11);
    ctx.font = '500 11px system-ui, sans-serif';
    ctx.fillStyle = '#93a0c9';
    ctx.fillText(u.title, x + 54, y + 24);
    // Mini HP.
    const bw = 74, bx = x + w - bw - 14;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, bx, y + 8, bw, 7, 3.5); ctx.fill();
    ctx.fillStyle = u.team === 'player' ? '#34d399' : '#f87171';
    const frac = Math.max(0, u.hp / u.maxHp);
    if (frac > 0) { rr(ctx, bx, y + 8, Math.max(4, bw * frac), 7, 3.5); ctx.fill(); }
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = '#c3cbec';
    ctx.textAlign = 'right';
    ctx.fillText(`${u.hp}/${u.maxHp}`, x + w - 14, y + 24);
    if (isCur) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('▶', x + w - 34, y + 11);
    }
  });

  drawUnitCard(ctx, view, x + 12, 402, w - 24);
  drawActions(ctx, view, x + 12, 556, w - 24);
}

function drawUnitCard(ctx, view, x, y, w) {
  const { state } = view;
  const unit = view.inspect ?? currentUnit(state);
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  rr(ctx, x, y, w, 142, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(180,195,255,0.25)'; ctx.lineWidth = 1.1; ctx.stroke();
  if (!unit) return;
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(x + 28, y + 28, 19, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, x + 28, y + 29);
  ctx.textAlign = 'left';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText(unit.name, x + 56, y + 20);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = unit.team === 'player' ? '#7ef0d4' : '#ff9a9a';
  ctx.fillText(`${unit.title} · ${unit.team === 'player' ? 'Hero' : 'Ash host'}`, x + 56, y + 38);
  // HP bar.
  const bw = w - 24;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, x + 12, y + 52, bw, 12, 6); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const g = ctx.createLinearGradient(x, 0, x + bw, 0);
  g.addColorStop(0, unit.team === 'player' ? '#10b981' : '#ef4444');
  g.addColorStop(1, unit.team === 'player' ? '#6ee7b7' : '#fca5a5');
  ctx.fillStyle = g;
  if (frac > 0) { rr(ctx, x + 12, y + 52, Math.max(8, bw * frac), 12, 6); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = '800 11.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, x + w / 2, y + 58.5);

  const terr = terrainAt(state, unit.x, unit.y);
  const stats = [
    ['MOV', unit.move], ['RNG', unit.minRange > 1 ? `${unit.minRange}–${unit.range}` : unit.range],
    ['DMG', unit.dmg], ['DEF', unit.def], ['SPD', unit.speed],
  ];
  stats.forEach(([label, val], i) => {
    const sx = x + 16 + i * ((w - 24) / 5);
    ctx.textAlign = 'left';
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.fillStyle = '#93a0c9';
    ctx.fillText(label, sx, y + 78);
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(String(val), sx, y + 94);
  });
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  const cd = unit.cd > 0 ? ` (ready in ${unit.cd})` : '';
  ctx.fillText(`✦ ${unit.ability.name}${cd}`, x + 12, y + 114);
  ctx.font = '500 11.5px system-ui, sans-serif';
  ctx.fillStyle = '#c3cbec';
  ctx.fillText(unit.ability.desc || unit.blurb, x + 12, y + 130);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#93a0c9';
  const bonus = [terr.def ? `+${terr.def} def` : '', terr.atk ? `+${terr.atk} atk` : '',
    terr.rangeBonus ? '+1 range' : ''].filter(Boolean).join(' · ');
  ctx.fillText(terr.name, x + w - 12, y + 114);
  void bonus;
}

function drawActions(ctx, view, x, y, w) {
  const a = view.actions;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(view.actionTitle ?? 'ACTIONS', x + 4, y - 2);
  const bh = 40, gap = 7;
  const rows = [
    ['move', a.move], ['attack', a.attack], ['ability', a.ability], ['wait', a.wait],
  ];
  rows.forEach(([id, spec], i) => {
    button(ctx, view, id, x, y + 10 + i * (bh + gap), w, bh, spec.label, {
      sub: spec.sub, key: spec.key, disabled: !spec.enabled,
      active: view.mode === id || (id === 'move' && view.mode === 'dash'),
      align: 'left', fontSize: 15,
    });
  });
}

function drawHintBar(ctx, view) {
  ctx.fillStyle = 'rgba(10,12,28,0.82)';
  rr(ctx, 14, 752, 918, 36, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(180,195,255,0.25)'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillStyle = '#e6ebff';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(view.hint ?? '', 28, 770);
  const log = view.state.log;
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.fillStyle = '#93a0c9';
  ctx.textAlign = 'right';
  if (log.length) ctx.fillText(log[log.length - 1], 918, 770);
}

function drawBanner(ctx, view) {
  const { banner, time } = view;
  const total = banner.until - banner.since;
  const t = (time - banner.since) / total;
  const alpha = t < 0.18 ? t / 0.18 : t > 0.78 ? (1 - t) / 0.22 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const y = 300;
  const g = ctx.createLinearGradient(0, y - 46, 0, y + 46);
  g.addColorStop(0, 'rgba(20,16,44,0)');
  g.addColorStop(0.5, 'rgba(20,16,44,0.88)');
  g.addColorStop(1, 'rgba(20,16,44,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - 52, PANEL_X - 10, 104);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(90, y - 34, PANEL_X - 200, 1.6);
  ctx.fillRect(90, y + 36, PANEL_X - 200, 1.6);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 40px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(banner.text, (PANEL_X - 10) / 2, y - 8);
  if (banner.sub) {
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#c3cbec';
    ctx.fillText(banner.sub, (PANEL_X - 10) / 2, y + 22);
  }
  ctx.restore();
}

// ---- Overlays ------------------------------------------------------------

function drawTitle(ctx, view) {
  ctx.fillStyle = 'rgba(8,8,24,0.52)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  const cx = STAGE_W / 2;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffb347';
  ctx.fillText('T H E   A S H   I S   R I S I N G', cx, 118);
  ctx.font = '900 84px Georgia, serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(60,20,0,0.85)';
  ctx.strokeText('EMBERFALL', cx, 178);
  const g = ctx.createLinearGradient(0, 140, 0, 216);
  g.addColorStop(0, '#fff3c4'); g.addColorStop(0.55, '#ffd166'); g.addColorStop(1, '#f97316');
  ctx.fillStyle = g;
  ctx.fillText('EMBERFALL', cx, 178);
  ctx.font = '800 30px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('T A C T I C S', cx, 232);
  ctx.font = '500 16.5px system-ui, sans-serif';
  ctx.fillStyle = '#dbe2fb';
  ctx.fillText('Five heroes. Two maps. One ford to hold against the ash host.', cx, 272);

  // Hero lineup.
  const heroes = alive(view.state, 'player');
  heroes.forEach((u, i) => {
    const hx = cx - 190 + i * 96;
    const fake = { ...u, flash: 0, face: 1 };
    drawUnit(ctx, fake, hx, 392, 1.12, view.time, { hideBar: true });
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(u.name, hx, 414);
    ctx.font = '500 11.5px system-ui, sans-serif';
    ctx.fillStyle = '#aeb8dd';
    ctx.fillText(u.title, hx, 430);
  });

  // Difficulty select.
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('DIFFICULTY', cx, 472);
  Object.entries(DIFFICULTIES).forEach(([id, d], i) => {
    button(ctx, view, `diff:${id}`, cx - 228 + i * 156, 488, 144, 46, d.label, {
      sub: d.blurb, active: view.difficulty === id, fontSize: 16,
    });
  });
  button(ctx, view, 'start', cx - 150, 556, 300, 58, '⚔  Start Battle', { fontSize: 21 });
  button(ctx, view, 'help', cx - 110, 628, 220, 42, 'How to Play', { fontSize: 15 });
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillStyle = '#aeb8dd';
  ctx.fillText('Mouse or keyboard · WASD/arrows move cursor · Enter confirm · Space end turn', cx, 700);
}

function drawGameOver(ctx, view) {
  const { state } = view;
  const won = view.result === 'won';
  ctx.fillStyle = won ? 'rgba(20,26,10,0.45)' : 'rgba(30,6,10,0.55)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  const cx = STAGE_W / 2, y = 130, w = 560, h = 520;
  panelBox(ctx, cx - w / 2, y, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 54px Georgia, serif';
  ctx.fillStyle = won ? '#ffd166' : '#f87171';
  ctx.fillText(won ? (view.isFinal ? 'THE ASH RECEDES' : 'MAP CLEARED') : 'THE SQUAD FALLS', cx, y + 62);
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillStyle = '#dbe2fb';
  ctx.fillText(won
    ? (view.isFinal ? 'Emberford breathes again. The ninth bell tolls for the living.'
      : 'The ford is yours — but the ruins beyond still burn.')
    : 'The embers take another five names. Rise and try again.', cx, y + 104);

  const s = state.stats;
  const rows = [
    ['Rounds fought', state.round],
    ['Foes felled', s.kills],
    ['Damage dealt', s.dealt],
    ['Damage taken', s.taken],
    ['Healing done', s.heals],
    ['Heroes standing', `${alive(state, 'player').length} / 5`],
  ];
  rows.forEach(([label, val], i) => {
    const ry = y + 148 + i * 34;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      rr(ctx, cx - 210, ry - 15, 420, 30, 7); ctx.fill();
    }
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#c3cbec';
    ctx.textAlign = 'left';
    ctx.fillText(label, cx - 190, ry);
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.fillText(String(val), cx + 190, ry);
  });
  ctx.textAlign = 'center';
  if (won && !view.isFinal) {
    button(ctx, view, 'next-map', cx - 170, y + h - 128, 340, 54, '▶  March to Map 2', { fontSize: 19 });
  } else {
    button(ctx, view, 'restart', cx - 170, y + h - 128, 340, 54,
      won ? '↻  Play Again' : '↻  Try Again', { fontSize: 19 });
  }
  button(ctx, view, 'to-title', cx - 90, y + h - 60, 180, 38, 'Title Screen', { fontSize: 14 });
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(6,6,20,0.72)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  const x = 240, y = 84, w = 800, h = 632;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('How to Play', x + 36, y + 46);
  const lines = [
    ['Goal', 'Defeat every foe on the map. Clear both maps to win the campaign.'],
    ['Turn order', 'Units act one at a time, fastest first (see the panel). On a hero\'s'],
    ['', 'turn: move once, then attack, use an ability, or Wait.'],
    ['Move', 'Blue tiles are reachable. Forest and hills cost 2 to enter;'],
    ['', 'the river is impassable except at the stone bridge.'],
    ['Terrain', 'Cinderwood +2 defence · Ruins +1 defence · Ashen Hill +2 attack'],
    ['', 'and +1 range for ranged weapons. Cover also lowers enemy hit chance.'],
    ['Combat', 'Hover a red-ringed foe for a damage preview. Survivors counterattack'],
    ['', 'at half strength if you stand in their reach. 10% of hits crit for 1.5×.'],
    ['Abilities', 'Each hero has a signature ability on a cooldown: Whirlwind,'],
    ['', 'Piercing Arrow, Ember Dash, Fireball and Mend.'],
    ['Controls', 'Click tiles/buttons, or WASD/arrows + Enter. Esc cancels,'],
    ['', 'Tab inspects the next unit, 1–4 pick an action, Space waits, M mutes.'],
  ];
  lines.forEach(([label, text], i) => {
    const ly = y + 102 + i * 34;
    if (label) {
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillStyle = '#7ef0d4';
      ctx.fillText(label, x + 36, ly);
    }
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillStyle = '#e6ebff';
    ctx.fillText(text, x + 168, ly);
  });
  button(ctx, view, 'close-help', x + w / 2 - 100, y + h - 64, 200, 44, 'Close', { fontSize: 16 });
}

// Re-exported so main.js can build the hover preview with the same maths.
export { damagePreview };
