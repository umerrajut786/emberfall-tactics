// Canvas-drawn unit sprites: hooded/helmeted chibi figures with class colours
// and a distinct weapon each. No image assets anywhere in the game.

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const SKIN = { player: '#f2c79b', enemy: '#9aa3ad' };

// Draw one unit with its feet at (cx, cy). `s` scales the ~66px-tall figure.
export function drawUnit(ctx, unit, cx, cy, s, time, opts = {}) {
  const bob = Math.sin(time * 2.2 + unit.bobSeed) * 1.6;
  const flash = unit.flash > 0 ? unit.flash : 0;
  const face = unit.face || 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s * face, s);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

  // Ground shadow (un-flipped ellipse reads the same either way).
  ctx.fillStyle = 'rgba(10,8,20,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob);
  const c = flash > 0.4 ? '#ffffff' : unit.color;
  const dark = flash > 0.4 ? '#e5e7eb' : unit.dark;

  // Cloak / robe: a tapered body with a darker hem and a belt.
  const body = ctx.createLinearGradient(0, -40, 0, 0);
  body.addColorStop(0, c);
  body.addColorStop(1, dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.quadraticCurveTo(-14, -26, -8, -38);
  ctx.lineTo(8, -38);
  ctx.quadraticCurveTo(14, -26, 13, 0);
  ctx.quadraticCurveTo(0, 4, -13, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Trim stripe + belt + clasp.
  ctx.fillStyle = unit.accent;
  ctx.fillRect(-2, -38, 4, 34);
  ctx.fillStyle = 'rgba(20,12,6,0.85)';
  ctx.fillRect(-10, -20, 20, 4);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-2.5, -20.5, 5, 5);

  // Head.
  ctx.fillStyle = flash > 0.4 ? '#fff' : SKIN[unit.team];
  ctx.beginPath();
  ctx.arc(0, -47, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Eyes (ember-red for the ash host).
  ctx.fillStyle = unit.team === 'enemy' ? '#ff3b30' : '#26221f';
  ctx.beginPath(); ctx.arc(3.4, -47, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-2.6, -47, 1.5, 0, Math.PI * 2); ctx.fill();
  if (unit.team === 'enemy') {
    ctx.fillStyle = 'rgba(255,70,50,0.35)';
    ctx.beginPath(); ctx.arc(3.4, -47, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-2.6, -47, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  drawHeadgear(ctx, unit, c, dark, flash);
  drawWeapon(ctx, unit, time, opts.swing ?? 0);
  ctx.restore();

  // Health bar + class glyph chip, drawn unscaled in screen space.
  if (!opts.hideBar) drawHealthBar(ctx, unit, cx, cy - 66 * s + bob * s, s);
}

function drawHeadgear(ctx, unit, c, dark, flash) {
  const kind = unit.cls;
  ctx.fillStyle = dark;
  if (kind === 'blade' || kind === 'captain') {
    // Steel helm with a crest.
    ctx.fillStyle = flash > 0.4 ? '#fff' : '#c7cedb';
    ctx.beginPath(); ctx.arc(0, -50, 10.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-10.5, -52, 21, 4);
    ctx.fillStyle = unit.accent;
    ctx.beginPath();
    ctx.moveTo(-2, -60); ctx.quadraticCurveTo(6, -68, 12, -60);
    ctx.quadraticCurveTo(5, -58, -2, -56); ctx.closePath(); ctx.fill();
  } else if (kind === 'archer' || kind === 'stinger') {
    // Hood.
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-11, -42);
    ctx.quadraticCurveTo(-12, -60, 1, -61);
    ctx.quadraticCurveTo(13, -59, 11, -42);
    ctx.quadraticCurveTo(6, -53, 0, -53);
    ctx.quadraticCurveTo(-7, -53, -11, -42);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; ctx.stroke();
  } else if (kind === 'lancer') {
    // Winged circlet.
    ctx.fillStyle = '#d9b45b';
    ctx.fillRect(-10, -55, 20, 4.5);
    ctx.fillStyle = unit.accent;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 9, -54);
      ctx.quadraticCurveTo(dir * 17, -62, dir * 18, -52);
      ctx.quadraticCurveTo(dir * 13, -50, dir * 9, -50);
      ctx.closePath(); ctx.fill();
    }
    // Hair.
    ctx.fillStyle = '#5b3a1e';
    ctx.beginPath(); ctx.arc(0, -52, 9.5, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  } else if (kind === 'mage' || kind === 'hexer') {
    // Tall pointed hat with a glowing tip.
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-13, -52);
    ctx.quadraticCurveTo(-4, -54, 3, -78);
    ctx.quadraticCurveTo(7, -62, 13, -52);
    ctx.quadraticCurveTo(0, -47, -13, -52);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = unit.accent;
    ctx.beginPath(); ctx.arc(3, -78, 3, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'cleric') {
    // Golden circlet + halo ring.
    ctx.strokeStyle = 'rgba(255,214,90,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, -62, 9, 3.4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath(); ctx.arc(0, -51, 9.8, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-10, -52, 3.4, 12); ctx.fillRect(6.6, -52, 3.4, 12);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-10, -55, 20, 3.6);
  } else if (kind === 'brute') {
    // Horns.
    ctx.fillStyle = '#e7ddc8';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 7, -55);
      ctx.quadraticCurveTo(dir * 17, -60, dir * 16, -48);
      ctx.quadraticCurveTo(dir * 11, -50, dir * 7, -49);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(0, -52, 10, Math.PI, Math.PI * 2); ctx.fill();
  } else {
    // Husk: tattered hood, ember cracks.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-11, -40);
    ctx.quadraticCurveTo(-13, -61, 0, -62);
    ctx.quadraticCurveTo(13, -61, 11, -40);
    ctx.lineTo(7, -46); ctx.lineTo(3, -41); ctx.lineTo(-2, -47); ctx.lineTo(-7, -41);
    ctx.closePath(); ctx.fill();
  }
}

function drawWeapon(ctx, unit, time, swing) {
  // swing 0..1 drives a quick arc when the unit attacks.
  const a = swing > 0 ? Math.sin(swing * Math.PI) * -1.5 : Math.sin(time * 2.2 + unit.bobSeed) * 0.06;
  ctx.save();
  ctx.translate(11, -30);
  ctx.rotate(a);
  const steel = '#dbe4f0';
  switch (unit.weapon) {
    case 'sword': {
      ctx.fillStyle = '#7c4a21'; ctx.fillRect(-1.6, -2, 3.2, 8);       // grip
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-5, -4, 10, 2.6);        // guard
      const blade = ctx.createLinearGradient(0, -34, 0, -4);
      blade.addColorStop(0, '#f4f8ff'); blade.addColorStop(1, steel);
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.moveTo(-2.6, -4); ctx.lineTo(0, -36); ctx.lineTo(2.6, -4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,90,120,0.6)'; ctx.lineWidth = 0.8; ctx.stroke();
      break;
    }
    case 'spear': {
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -34); ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath();
      ctx.moveTo(-3.4, -34); ctx.lineTo(0, -48); ctx.lineTo(3.4, -34);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = unit.accent;                                       // pennant
      ctx.beginPath();
      ctx.moveTo(0, -34); ctx.lineTo(11, -30); ctx.lineTo(0, -26);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'bow': {
      ctx.strokeStyle = '#6d4420'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(2, -8, 17, -Math.PI * 0.62, Math.PI * 0.62); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.1;
      const y1 = -8 - 15.5, y2 = -8 + 15.5;
      ctx.beginPath(); ctx.moveTo(2 + 17 * Math.cos(-Math.PI * 0.62), y1 + 2);
      ctx.lineTo(2 + 17 * Math.cos(Math.PI * 0.62), y2 - 2); ctx.stroke();
      ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 1.8;                 // arrow
      ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(14, -8); ctx.stroke();
      ctx.fillStyle = steel;
      ctx.beginPath(); ctx.moveTo(14, -10.5); ctx.lineTo(19, -8); ctx.lineTo(14, -5.5);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'staff': {
      ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(2, -36); ctx.stroke();
      const glow = ctx.createRadialGradient(2, -42, 1, 2, -42, 11);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.35, unit.accent);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(2, -42, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = unit.accent;
      ctx.beginPath(); ctx.arc(2, -42, 4.6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'mace': {
      ctx.strokeStyle = '#7c4a21'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -20); ctx.stroke();
      ctx.fillStyle = '#f4c542';
      ctx.beginPath(); ctx.arc(0, -27, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(-2, -30, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(146,96,10,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, -27, 7.5, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'maul': {
      ctx.strokeStyle = '#4a2c14'; ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -26); ctx.stroke();
      ctx.fillStyle = '#3f4756';
      rr(ctx, -9, -42, 18, 17, 3); ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(-9, -33, 18, 3);
      break;
    }
    default: { // claw
      ctx.strokeStyle = '#d6d3cd'; ctx.lineWidth = 2.2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 4, -4);
        ctx.quadraticCurveTo(i * 6, -14, i * 8, -20);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export function drawHealthBar(ctx, unit, cx, topY, s = 1) {
  const w = 38 * s, h = 6;
  const x = cx - w / 2, y = topY;
  ctx.fillStyle = 'rgba(8,8,16,0.72)';
  rr(ctx, x - 1, y - 1, w + 2, h + 2, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.team === 'player'
    ? (frac > 0.35 ? '#34d399' : '#fbbf24')
    : (frac > 0.35 ? '#f87171' : '#ef4444');
  if (frac > 0) { rr(ctx, x, y, Math.max(3, w * frac), h, 2.5); ctx.fill(); }
  // Class glyph chip at the bar's left end.
  ctx.fillStyle = unit.color;
  ctx.beginPath(); ctx.arc(x - 5, y + h / 2, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, x - 5, y + h / 2 + 0.5);
}
