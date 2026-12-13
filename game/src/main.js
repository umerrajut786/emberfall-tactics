// Emberfall Tactics — game orchestration: screens, activations, animation,
// and wiring between rules.js (logic), ai.js (enemy plans), render.js
// (drawing) and input.js (pointer/keyboard).
//
// Demo scenes for screenshots: ?scene=title | mid | attack | map2 | victory
// (or ?demo=1 for the mid-battle scene). Normal play starts at the title.

import { MAPS } from './config.js';
import { createBattle, currentUnit } from './state.js';
import {
  reachable, targetsFrom, tilesInReach, abilityTargets, abilityReady,
  resolveAttack, resolveAbility, battleResult, advanceTurn, beginBattle,
  unitAt, manhattan, reachFrom, damagePreview, key,
} from './rules.js';
import { planEnemyTurn } from './ai.js';
import { render, tileToScreen, screenToTile, STAGE_W, STAGE_H } from './render.js';
import { attachInput, stageTransform } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let difficulty = 'normal';
let state = createBattle(0, difficulty);
let screen = 'title'; // 'title' | 'battle' | 'over'
let result = null;
let mode = 'idle'; // 'idle' | 'move' | 'attack' | 'ability' | 'dash'
let mouse = null;
let hover = null;
let cursor = { x: 1, y: 4 };
let inspect = null;
let banner = null;
let showHelp = false;
let busy = false;
let swing = null;
let buttons = [];
let floaters = [];
let particles = [];
let projectiles = [];
let time = 0;

const tweens = [];
function tween(dur, update) {
  return new Promise((resolve) => tweens.push({ dur, age: 0, update, resolve }));
}
const wait = (ms) => tween(ms / 1000, () => {});

function setBanner(text, sub = '', secs = 1.7) {
  banner = { text, sub, since: time, until: time + secs };
}
function say(text) { if (statusEl) statusEl.textContent = text; }

// ---- Battle flow ---------------------------------------------------------

function startCampaign() {
  state = createBattle(0, difficulty);
  beginBattle(state);
  screen = 'battle';
  result = null;
  inspect = null;
  setBanner(state.map.name, state.map.objective, 2.2);
  sfx.turn();
  startActivation(currentUnit(state));
}

function nextMap(carryStats) {
  const carry = {};
  for (const h of state.units.filter((u) => u.team === 'player')) {
    carry[h.name] = h.alive ? h.hp / h.maxHp : 0;
  }
  state = createBattle(1, difficulty, carry);
  if (carryStats) state.stats = { ...carryStats };
  beginBattle(state);
  screen = 'battle';
  result = null;
  inspect = null;
  setBanner(state.map.name, 'Survivors recover some strength. ' + state.map.objective, 2.4);
  sfx.turn();
  startActivation(currentUnit(state));
}

function startActivation(unit) {
  if (!unit) return finishIfDecided();
  cursor = { x: unit.x, y: unit.y };
  inspect = unit;
  if (unit.team === 'enemy') {
    mode = 'idle';
    say(`${unit.name} is acting.`);
    runEnemy(unit);
  } else {
    mode = 'move';
    say(`${unit.name}'s turn. Move, then attack or use ${unit.ability.name}.`);
    sfx.select();
  }
}

function endActivation() {
  if (finishIfDecided()) return;
  const prevRound = state.round;
  const next = advanceTurn(state);
  if (!next) return finishIfDecided();
  if (state.round !== prevRound) {
    setBanner(`Round ${state.round}`, '', 1.3);
    sfx.turn();
  }
  startActivation(next);
}

function finishIfDecided() {
  const r = battleResult(state);
  if (!r) return false;
  result = r;
  screen = 'over';
  mode = 'idle';
  if (r === 'won') sfx.victory(); else sfx.defeat();
  say(r === 'won' ? 'Victory!' : 'Defeat.');
  return true;
}

async function runEnemy(unit) {
  busy = true;
  await wait(520);
  if (screen !== 'battle' || !unit.alive) { busy = false; return; }
  const plan = planEnemyTurn(state, unit);
  if (plan.path.length > 1) await animateMove(unit, plan.path);
  unit.moved = true;
  if (plan.action === 'attack' && plan.target?.alive) {
    await animateAttack(unit, plan.target);
  } else if (plan.action === 'ability') {
    await animateAbility(unit, plan.target);
  } else {
    await wait(260);
  }
  unit.acted = true;
  busy = false;
  endActivation();
}

// ---- Animation -----------------------------------------------------------

async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileToScreen(path[i - 1].x, path[i - 1].y, state);
    const to = tileToScreen(path[i].x, path[i].y, state);
    unit.face = to.x >= from.x ? 1 : -1;
    unit.x = path[i].x;
    unit.y = path[i].y;
    const dx = from.x - to.x, dy = from.y - to.y;
    await tween(0.14, (t) => {
      unit.px = dx * (1 - t);
      unit.py = dy * (1 - t) - Math.sin(t * Math.PI) * 5;
    });
    unit.px = 0; unit.py = 0;
  }
}

function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      r: 2 + Math.random() * 3.4, color, age: 0, life: 0.45 + Math.random() * 0.4,
    });
  }
}

function floater(unit, text, color, size = 25) {
  const c = tileToScreen(unit.x, unit.y, state);
  floaters.push({ x: c.x, y: c.y - 78, text, color, size, age: 0, life: 1.15 });
}

function showEvents(events) {
  for (const e of events) {
    if (e.type === 'miss') { floater(e.defender, 'MISS', '#cbd5e1', 19); sfx.miss(); }
    else if (e.type === 'crit') { floater(e.defender, `CRIT ${e.dmg}`, '#fb923c', 31); sfx.crit(); }
    else if (e.type === 'hit') {
      floater(e.defender, `-${e.dmg}`, e.defender.team === 'player' ? '#fca5a5' : '#ffffff');
      sfx.hit();
    } else if (e.type === 'heal') { floater(e.defender, `+${e.dmg}`, '#4ade80'); sfx.heal(); }
    else if (e.type === 'death') {
      const c = tileToScreen(e.defender.x, e.defender.y, state);
      burst(c.x, c.y - 30, e.defender.team === 'enemy' ? '#fb923c' : '#7ef0d4', 26, 170);
      floater(e.defender, 'FALLEN', '#ffd166', 21);
      sfx.death();
    } else if (e.type === 'blast') {
      const c = tileToScreen(e.tile.x, e.tile.y, state);
      burst(c.x, c.y - 16, '#fb923c', 34, 210);
      burst(c.x, c.y - 16, '#fde68a', 18, 130);
      sfx.fire();
    }
  }
}

async function lunge(unit, target) {
  const a = tileToScreen(unit.x, unit.y, state);
  const b = tileToScreen(target.x, target.y, state);
  unit.face = b.x >= a.x ? 1 : -1;
  const dx = Math.sign(b.x - a.x) * 17, dy = Math.sign(b.y - a.y) * 7;
  sfx.swing();
  swing = { id: unit.id, t: 0 };
  await tween(0.3, (t) => {
    const k = Math.sin(t * Math.PI);
    unit.px = dx * k; unit.py = dy * k;
    if (swing) swing.t = t;
  });
  unit.px = 0; unit.py = 0; swing = null;
}

async function shoot(unit, target, kind) {
  const a = tileToScreen(unit.x, unit.y, state);
  const b = tileToScreen(target.x, target.y, state);
  unit.face = b.x >= a.x ? 1 : -1;
  if (kind === 'arrow') sfx.bow(); else sfx.fire();
  swing = { id: unit.id, t: 0 };
  const dur = kind === 'arrow' ? 0.34 : 0.52;
  projectiles.push({
    x1: a.x + unit.face * 12, y1: a.y - 38, x2: b.x, y2: b.y - 30,
    age: 0, dur, kind, arc: kind === 'arrow' ? 42 : 95,
  });
  await tween(dur, (t) => { if (swing) swing.t = t; });
  swing = null;
}

const isRanged = (unit) => unit.range > 1;

// Attack with counterattack, animated in two beats.
async function animateAttack(attacker, defender, opts = {}) {
  if (isRanged(attacker) && !opts.melee) {
    await shoot(attacker, defender, attacker.weapon === 'bow' ? 'arrow' : 'bolt');
  } else {
    await lunge(attacker, defender);
  }
  const events = resolveAttack(state, attacker, defender, { ...opts, counter: false });
  showEvents(events);
  await wait(430);
  if (defender.alive && opts.counter !== false) {
    const { min, max } = reachFrom(state, defender, defender.x, defender.y);
    const d = manhattan(defender.x, defender.y, attacker.x, attacker.y);
    if (d >= min && d <= max) {
      if (isRanged(defender)) await shoot(defender, attacker, defender.weapon === 'bow' ? 'arrow' : 'bolt');
      else await lunge(defender, attacker);
      const counter = resolveAttack(state, defender, attacker,
        { power: Math.ceil(defender.dmg / 2), counter: false });
      showEvents(counter);
      await wait(430);
    }
  }
}

async function animateAbility(unit, target) {
  const ab = unit.ability;
  if (ab.kind === 'aoe-self') {
    sfx.swing();
    swing = { id: unit.id, t: 0 };
    const c = tileToScreen(unit.x, unit.y, state);
    burst(c.x, c.y - 26, unit.accent, 22, 190);
    await tween(0.42, (t) => { if (swing) swing.t = t; });
    swing = null;
    showEvents(resolveAbility(state, unit, null));
  } else if (ab.kind === 'shot') {
    await shoot(unit, target, 'arrow');
    showEvents(resolveAbility(state, unit, target));
  } else if (ab.kind === 'aoe-tile') {
    await shoot(unit, target, 'bolt');
    showEvents(resolveAbility(state, unit, target));
  } else if (ab.kind === 'heal') {
    const c = tileToScreen(target.x, target.y, state);
    burst(c.x, c.y - 34, '#4ade80', 18, 80);
    showEvents(resolveAbility(state, unit, target));
  }
  await wait(460);
}

// ---- Player actions --------------------------------------------------------

const cur = () => currentUnit(state);
const playerTurn = () => screen === 'battle' && !busy && cur()?.team === 'player';

async function playerMove(tile) {
  const unit = cur();
  const budget = mode === 'dash' ? unit.ability.power : unit.move;
  const node = reachable(state, unit, budget).get(key(tile.x, tile.y));
  if (!node || node.path.length < 2) { sfx.denied(); return; }
  busy = true;
  await animateMove(unit, node.path);
  if (mode === 'dash') unit.cd = unit.ability.cd;
  else unit.moved = true;
  busy = false;
  cursor = { x: unit.x, y: unit.y };
  mode = targetsFrom(state, unit, unit.x, unit.y).length ? 'attack' : 'idle';
  if (finishIfDecided()) return;
  say(`${unit.name} moved. ${mode === 'attack' ? 'Choose a target.' : 'Attack, ability, or Wait.'}`);
}

async function playerAttack(target) {
  const unit = cur();
  busy = true;
  mode = 'idle';
  await animateAttack(unit, target);
  unit.acted = true;
  busy = false;
  endActivation();
}

async function playerAbility(target) {
  const unit = cur();
  if (unit.ability.kind === 'dash') {
    mode = 'dash';
    sfx.select();
    say(`${unit.name} dashes — pick a blue tile, then attack.`);
    return;
  }
  busy = true;
  mode = 'idle';
  await animateAbility(unit, target);
  unit.acted = true;
  busy = false;
  endActivation();
}

function playerWait() {
  if (!playerTurn()) return;
  const unit = cur();
  unit.acted = true;
  state.log.push(`${unit.name} waits.`);
  sfx.select();
  endActivation();
}

function setMode(next) {
  if (!playerTurn()) return;
  const unit = cur();
  if (next === 'move' && unit.moved) return sfx.denied();
  if (next === 'attack' && !targetsFrom(state, unit, unit.x, unit.y).length) return sfx.denied();
  if (next === 'ability' && !abilityReady(state, unit)) return sfx.denied();
  mode = mode === next ? 'idle' : next;
  sfx.select();
}

// ---- Click / key handling --------------------------------------------------

function clickTile(tile) {
  if (screen !== 'battle' || busy || !tile) return;
  cursor = tile;
  const unit = cur();
  const occupant = unitAt(state, tile.x, tile.y);
  if (occupant) inspect = occupant;
  if (!playerTurn()) return;

  if (mode === 'move' || mode === 'dash') {
    const budget = mode === 'dash' ? unit.ability.power : unit.move;
    const node = reachable(state, unit, budget).get(key(tile.x, tile.y));
    if (node && node.path.length > 1) return playerMove(tile);
    if (occupant && occupant.team === 'enemy'
      && targetsFrom(state, unit, unit.x, unit.y).includes(occupant)) {
      return playerAttack(occupant);
    }
    if (occupant === unit) { mode = 'idle'; sfx.select(); }
    return;
  }
  if (mode === 'attack') {
    if (occupant && targetsFrom(state, unit, unit.x, unit.y).includes(occupant)) {
      return playerAttack(occupant);
    }
    sfx.denied();
    return;
  }
  if (mode === 'ability') {
    const ab = unit.ability;
    if (ab.kind === 'aoe-self') return playerAbility(null);
    if (ab.kind === 'aoe-tile') {
      const ok = tilesInReach(state, unit, unit.x, unit.y, ab)
        .some((t) => t.x === tile.x && t.y === tile.y);
      if (ok) return playerAbility(tile);
    } else if (occupant && abilityTargets(state, unit).includes(occupant)) {
      return playerAbility(occupant);
    }
    sfx.denied();
    return;
  }
  // Idle: clicking a foe in reach attacks; clicking the hero opens movement.
  if (occupant === unit && !unit.moved) setMode('move');
  else if (occupant && occupant.team === 'enemy'
    && targetsFrom(state, unit, unit.x, unit.y).includes(occupant)) playerAttack(occupant);
}

function pressButton(id) {
  if (id === 'mute') {
    setMuted(!isMuted());
    if (!isMuted()) sfx.select();
    return;
  }
  if (id === 'help') { showHelp = true; sfx.select(); return; }
  if (id === 'close-help') { showHelp = false; sfx.select(); return; }
  if (showHelp) return;
  if (id.startsWith('diff:')) {
    difficulty = id.slice(5);
    state = createBattle(0, difficulty);
    sfx.select();
    return;
  }
  if (id === 'start') return startCampaign();
  if (id === 'next-map') return nextMap(state.stats);
  if (id === 'restart') return startCampaign();
  if (id === 'to-title') {
    state = createBattle(0, difficulty);
    screen = 'title';
    result = null;
    return;
  }
  if (id === 'wait') return playerWait();
  if (['move', 'attack', 'ability'].includes(id)) {
    if (id === 'ability' && mode !== 'ability' && playerTurn()
      && cur().ability.kind === 'aoe-self' && abilityReady(state, cur())) {
      return playerAbility(null);
    }
    return setMode(id);
  }
}

attachInput(canvas, {
  onMove(pos) {
    mouse = pos;
    hover = screen === 'battle' ? screenToTile(pos.x, pos.y, state) : null;
    if (hover) {
      const occupant = unitAt(state, hover.x, hover.y);
      if (occupant) inspect = occupant;
      else if (playerTurn()) inspect = cur();
    }
  },
  onDown(pos) {
    mouse = pos;
    const hit = [...buttons].reverse().find((b) => !b.disabled
      && pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
    if (hit) return pressButton(hit.id);
    if (showHelp) return;
    clickTile(screenToTile(pos.x, pos.y, state));
  },
  onLeave() { mouse = null; hover = null; },
  onCursor(dx, dy) {
    if (screen !== 'battle') return;
    cursor = {
      x: Math.max(0, Math.min(11, cursor.x + dx)),
      y: Math.max(0, Math.min(8, cursor.y + dy)),
    };
    hover = null;
    const occupant = unitAt(state, cursor.x, cursor.y);
    if (occupant) inspect = occupant;
    sfx.select();
  },
  onConfirm() {
    if (showHelp) { showHelp = false; return; }
    if (screen === 'title') return startCampaign();
    if (screen === 'over') {
      return result === 'won' && state.mapIndex === 0 ? nextMap(state.stats) : startCampaign();
    }
    clickTile(hover ?? cursor);
  },
  onCancel() {
    if (showHelp) { showHelp = false; return; }
    if (playerTurn()) mode = 'idle';
  },
  onWait() { playerWait(); },
  onCycle(dir) {
    const units = state.units.filter((u) => u.alive);
    const i = units.findIndex((u) => inspect && u.id === inspect.id);
    inspect = units[(i + dir + units.length) % units.length];
    cursor = { x: inspect.x, y: inspect.y };
    sfx.select();
  },
  onActionKey(n) {
    pressButton(['move', 'attack', 'ability', 'wait'][n - 1]);
  },
  onMute() { pressButton('mute'); },
  onHelp() { showHelp = !showHelp; },
});

// ---- View model --------------------------------------------------------------

function actionSpecs() {
  const unit = cur();
  const mine = screen === 'battle' && unit?.team === 'player' && !busy;
  const targets = unit ? targetsFrom(state, unit, unit.x, unit.y) : [];
  const ab = unit?.ability;
  return {
    move: {
      label: 'Move', key: '1',
      sub: !unit ? '' : unit.moved ? 'already moved' : `up to ${unit.move} tiles`,
      enabled: mine && !unit.moved,
    },
    attack: {
      label: 'Attack', key: '2',
      sub: targets.length ? `${targets.length} foe${targets.length > 1 ? 's' : ''} in reach`
        : 'no foe in reach',
      enabled: mine && targets.length > 0,
    },
    ability: {
      label: ab ? `✦ ${ab.name}` : 'Ability', key: '3',
      sub: !unit ? '' : unit.cd > 0 ? `ready in ${unit.cd} turn${unit.cd > 1 ? 's' : ''}`
        : ab.desc,
      enabled: mine && abilityReady(state, unit),
    },
    wait: {
      label: 'Wait', key: 'Space',
      sub: 'end this hero\'s turn',
      enabled: mine,
    },
  };
}

function hintText() {
  if (screen === 'title') return 'Choose a difficulty and start the battle.';
  if (screen === 'over') return result === 'won' ? 'Victory — march on or play again.' : 'Defeat — try again, hero.';
  const unit = cur();
  if (!unit) return '';
  if (busy || unit.team === 'enemy') return `${unit.name} is acting…`;
  switch (mode) {
    case 'move': return `${unit.name}: click a blue tile to move (forest/hills cost 2). Red tiles = attack reach.`;
    case 'dash': return `${unit.name}: dash to a blue tile — you may still attack after.`;
    case 'attack': return `${unit.name}: click a red-ringed foe. Hover for the damage preview.`;
    case 'ability': return unit.ability.kind === 'heal'
      ? `${unit.name}: click a wounded ally to mend.`
      : `${unit.name}: aim ${unit.ability.name}.`;
    default: return `${unit.name}'s turn — Move, Attack, ${unit.ability.name}, or Wait (Space).`;
  }
}

function buildView() {
  const unit = cur();
  const view = {
    state, time, screen, result, mode, mouse, hover, cursor, inspect,
    banner, showHelp, muted: isMuted(), difficulty, swing,
    floaters, particles, projectiles, buttons: [],
    actions: actionSpecs(),
    actionTitle: unit && screen === 'battle'
      ? (unit.team === 'player' ? `${unit.name.toUpperCase()} — ACTIONS` : 'ENEMY TURN')
      : 'ACTIONS',
    hint: hintText(),
    isFinal: state.mapIndex === MAPS.length - 1,
    moveTiles: null, attackTiles: null, abilityTiles: null,
    targetIds: null, pathPreview: null, blastPreview: null, preview: null,
  };
  if (screen === 'battle' && unit?.team === 'player' && !busy) {
    const focus = hover ?? cursor;
    if (mode === 'move' || mode === 'dash') {
      const budget = mode === 'dash' ? unit.ability.power : unit.move;
      const reach = reachable(state, unit, budget);
      view.moveTiles = [...reach.values()].filter((n) => n.path.length > 1);
      view.attackTiles = tilesInReach(state, unit, unit.x, unit.y);
      view.targetIds = new Set(targetsFrom(state, unit, unit.x, unit.y).map((u) => u.id));
      const node = focus && reach.get(key(focus.x, focus.y));
      if (node && node.path.length > 1) view.pathPreview = node.path;
    } else if (mode === 'attack') {
      view.attackTiles = tilesInReach(state, unit, unit.x, unit.y);
      view.targetIds = new Set(targetsFrom(state, unit, unit.x, unit.y).map((u) => u.id));
    } else if (mode === 'ability') {
      const ab = unit.ability;
      view.abilityTiles = tilesInReach(state, unit, unit.x, unit.y, ab);
      if (ab.kind === 'aoe-self') {
        view.targetIds = new Set(state.units
          .filter((u) => u.alive && u.team === 'enemy' && manhattan(unit.x, unit.y, u.x, u.y) === 1)
          .map((u) => u.id));
      } else if (ab.kind === 'aoe-tile') {
        if (focus && view.abilityTiles.some((t) => t.x === focus.x && t.y === focus.y)) {
          view.blastPreview = [{ x: focus.x, y: focus.y },
            ...[[1, 0], [-1, 0], [0, 1], [0, -1]]
              .map(([dx, dy]) => ({ x: focus.x + dx, y: focus.y + dy }))
              .filter((t) => t.x >= 0 && t.y >= 0 && t.x < 12 && t.y < 9)];
          view.targetIds = new Set(state.units
            .filter((u) => u.alive && u.team === 'enemy'
              && manhattan(focus.x, focus.y, u.x, u.y) <= 1)
            .map((u) => u.id));
        }
      } else {
        view.targetIds = new Set(abilityTargets(state, unit).map((u) => u.id));
      }
    } else {
      view.attackTiles = tilesInReach(state, unit, unit.x, unit.y);
    }
    // Damage / heal preview for the focused target.
    if (focus) {
      const occupant = unitAt(state, focus.x, focus.y);
      if (occupant && view.targetIds?.has(occupant.id)) {
        if (mode === 'ability' && unit.ability.kind === 'heal') {
          view.preview = {
            attacker: unit, defender: occupant, heal: true,
            amount: Math.min(unit.ability.power, occupant.maxHp - occupant.hp),
          };
        } else if (occupant.team === 'enemy') {
          const opts = mode === 'ability' && unit.ability.kind === 'shot'
            ? { power: unit.ability.power, ignoreCover: true } : {};
          const prev = damagePreview(state, unit, occupant, opts);
          let counter = 0;
          if (!prev.lethal && !(mode === 'ability')) {
            const { min, max } = reachFrom(state, occupant, occupant.x, occupant.y);
            const d = manhattan(occupant.x, occupant.y, unit.x, unit.y);
            if (d >= min && d <= max) {
              counter = damagePreview(state, occupant, unit,
                { power: Math.ceil(occupant.dmg / 2) }).dmg;
            }
          }
          view.preview = { attacker: unit, defender: occupant, ...prev, counter };
        }
      }
    }
  }
  return view;
}

// ---- Demo scenes (screenshots) ----------------------------------------------

function setupMidBattle() {
  state = createBattle(0, 'normal');
  const byName = (name, nth = 0) => state.units.filter((u) => u.name === name)[nth];
  const set = (u, x, y, hp) => { u.x = x; u.y = y; if (hp) u.hp = hp; u.face = u.team === 'player' ? 1 : -1; };
  set(byName('Sera'), 6, 1);            // archer on the hill: +1 range
  set(byName('Kael'), 5, 3, 21);
  set(byName('Dain'), 6, 4, 19);        // on the bridge
  set(byName('Wren'), 4, 5);
  set(byName('Mira'), 3, 4, 18);
  set(byName('Husk', 0), 9, 2, 9);
  set(byName('Husk', 1), 9, 5, 14);
  set(byName('Husk', 2), 10, 6);
  set(byName('Stinger', 0), 11, 1);
  set(byName('Stinger', 1), 11, 7, 11);
  set(byName('Hexer'), 10, 3, 13);
  set(byName('Ash Captain'), 8, 4, 24);
  state.round = 3;
  state.stats = { dealt: 47, taken: 26, kills: 0, lost: 0, heals: 6 };
  state.log = ['Kael hits Ash Captain for 8.', 'Sera crits Husk for 12.', '— Round 3 —'];
  const sera = byName('Sera');
  state.queue = [sera.id, ...state.queue.filter((id) => id !== sera.id)];
  state.turnPos = 0;
  beginBattle(state);
  screen = 'battle';
  mode = 'move';
  inspect = sera;
  cursor = { x: sera.x, y: sera.y };
  hover = { x: 6, y: 2 };
  banner = null;
}

function applyScene() {
  const params = new URLSearchParams(location.search);
  const scene = params.get('scene') ?? (params.get('demo') ? 'mid' : null);
  if (!scene || scene === 'title') return;
  if (scene === 'mid') setupMidBattle();
  else if (scene === 'attack') {
    setupMidBattle();
    mode = 'attack';
    hover = { x: 9, y: 2 }; // the wounded husk: preview card shows
    cursor = { x: 9, y: 2 };
  } else if (scene === 'map2') {
    state = createBattle(1, 'normal');
    beginBattle(state);
    screen = 'battle';
    mode = 'move';
    inspect = cur();
    cursor = { x: inspect.x, y: inspect.y };
    setBanner(state.map.name, state.map.objective, 2.2);
  } else if (scene === 'victory') {
    setupMidBattle();
    for (const foe of state.units.filter((u) => u.team === 'enemy')) {
      foe.hp = 0; foe.alive = false;
    }
    state.stats = { dealt: 132, taken: 41, kills: 8, lost: 0, heals: 18 };
    state.round = 7;
    state.mapIndex = 1; // present as the campaign-ending victory
    result = 'won';
    screen = 'over';
    mode = 'idle';
    hover = null;
  }
}

// ---- Main loop ----------------------------------------------------------------

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();
applyScene();
say('Emberfall Tactics. Press Enter or click Start Battle.');

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;

  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.age += dt;
    tw.update(Math.min(1, tw.age / tw.dur));
    if (tw.age >= tw.dur) { tweens.splice(i, 1); tw.resolve(); }
  }
  for (const list of [floaters, particles, projectiles]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      item.age += dt;
      if (item.vx !== undefined) {
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.vy += 260 * dt;
      }
      const life = item.life ?? item.dur;
      if (item.age >= life) list.splice(i, 1);
    }
  }
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3.2);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d0f22';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const t = stageTransform(canvas);
  ctx.setTransform(t.scale, 0, 0, t.scale, t.ox, t.oy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, STAGE_W, STAGE_H);
  ctx.clip();
  const view = buildView();
  render(ctx, view);
  buttons = view.buttons;
  ctx.restore();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
