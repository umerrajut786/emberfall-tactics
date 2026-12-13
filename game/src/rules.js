// Emberfall Tactics rules: movement, targeting, damage, abilities, turn flow.
// Pure functions over the state built in state.js — no DOM, no canvas — so the
// Node test suite imports this file directly and plays whole battles headlessly.

import { COLS, ROWS, TERRAIN } from './config.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(state, x, y) {
  if (!inBounds(x, y)) return TERRAIN.W;
  return TERRAIN[state.rows[y][x]] ?? TERRAIN['.'];
}
export function terrainChar(state, x, y) {
  return inBounds(x, y) ? state.rows[y][x] : 'W';
}
export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
}
export const alive = (state, team) =>
  state.units.filter((u) => u.alive && (team === undefined || u.team === team));
export const foesOf = (state, unit) => alive(state, unit.team === 'player' ? 'enemy' : 'player');
export const alliesOf = (state, unit) => alive(state, unit.team);

// Initiative: fastest first; heroes win ties so the player opens most rounds.
export function initiativeOrder(state) {
  return alive(state)
    .slice()
    .sort((a, b) => b.speed - a.speed
      || (a.team === b.team ? a.id - b.id : a.team === 'player' ? -1 : 1))
    .map((u) => u.id);
}

// Dijkstra over terrain costs. Occupied tiles block passage and landing.
// Returns a Map key -> {x, y, cost, path:[{x,y}...]} including the start tile.
export function reachable(state, unit, budget = unit.move) {
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  const best = new Map([[key(unit.x, unit.y), start]]);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const cost = cur.cost + terrainAt(state, x, y).cost;
      if (cost > budget) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.id !== unit.id) continue;
      const prev = best.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(key(x, y), node);
      frontier.push(node);
    }
  }
  return best;
}

// Effective attack reach from a tile: hills extend ranged weapons by one.
export function reachFrom(state, unit, x, y, ability = null) {
  const base = ability ? ability.range : unit.range;
  const bonus = base > 1 ? terrainAt(state, x, y).rangeBonus : 0;
  return { min: ability ? 1 : unit.minRange, max: base + bonus };
}

export function tilesInReach(state, unit, x, y, ability = null) {
  const { min, max } = reachFrom(state, unit, x, y, ability);
  const out = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max) out.push({ x: tx, y: ty });
    }
  }
  return out;
}

// Enemies `unit` could strike standing on (x, y) with a basic attack.
export function targetsFrom(state, unit, x, y) {
  const { min, max } = reachFrom(state, unit, x, y);
  return foesOf(state, unit).filter((f) => {
    const d = manhattan(x, y, f.x, f.y);
    return d >= min && d <= max;
  });
}

// Deterministic damage preview (what the UI shows); the roll adds hit/crit.
export function damagePreview(state, attacker, defender, opts = {}) {
  const power = opts.power ?? attacker.dmg;
  const hillAtk = terrainAt(state, attacker.x, attacker.y).atk;
  const cover = opts.ignoreCover ? 0 : terrainAt(state, defender.x, defender.y).def;
  const dmg = Math.max(1, power + hillAtk - cover - defender.def);
  const hit = Math.max(55, Math.min(98, 92 - cover * 6));
  return { dmg, hit, crit: Math.ceil(dmg * 1.5), lethal: dmg >= defender.hp };
}

function log(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
}

// Apply raw damage; returns true if the unit fell. Keeps stats and log honest.
export function applyDamage(state, source, target, amount, label) {
  target.hp = Math.max(0, target.hp - amount);
  target.flash = 1;
  if (source && source.team === 'player' && target.team === 'enemy') state.stats.dealt += amount;
  if (target.team === 'player') state.stats.taken += amount;
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    if (target.team === 'enemy') state.stats.kills++;
    else state.stats.lost++;
    log(state, `${target.name} falls${label ? ` to ${label}` : ''}.`);
    return true;
  }
  return false;
}

// One basic attack including the defender's counterattack when it survives and
// the attacker stands inside its reach. Returns a list of events for animation:
// {type:'hit'|'miss'|'crit'|'counter'|'death', attacker, defender, dmg}
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  const strike = (a, d, power, isCounter) => {
    const prev = damagePreview(state, a, d, { power, ignoreCover: opts.ignoreCover });
    const roll = state.rng() * 100;
    if (roll > prev.hit) {
      events.push({ type: 'miss', attacker: a, defender: d, dmg: 0, counter: isCounter });
      log(state, `${a.name} misses ${d.name}.`);
      return false;
    }
    const crit = state.rng() < 0.1;
    const dmg = crit ? prev.crit : prev.dmg;
    const died = applyDamage(state, a, d, dmg, a.name);
    events.push({ type: crit ? 'crit' : 'hit', attacker: a, defender: d, dmg, counter: isCounter });
    log(state, `${a.name} ${crit ? 'crits' : 'hits'} ${d.name} for ${dmg}.`);
    if (died) events.push({ type: 'death', attacker: a, defender: d, dmg: 0, counter: isCounter });
    return died;
  };
  const died = strike(attacker, defender, opts.power ?? attacker.dmg, false);
  if (!died && defender.alive && opts.counter !== false) {
    const { min, max } = reachFrom(state, defender, defender.x, defender.y);
    const d = manhattan(defender.x, defender.y, attacker.x, attacker.y);
    if (d >= min && d <= max) {
      strike(defender, attacker, Math.ceil(defender.dmg / 2), true);
    }
  }
  return events;
}

// Ability resolution. `target` is a unit (shot/heal), a tile {x,y} (aoe-tile),
// or null (aoe-self). Dash is movement, handled by the caller. Sets cooldown.
export function resolveAbility(state, unit, target) {
  const ab = unit.ability;
  const events = [];
  unit.cd = ab.cd;
  if (ab.kind === 'aoe-self') {
    const victims = foesOf(state, unit).filter((f) => manhattan(unit.x, unit.y, f.x, f.y) === 1);
    log(state, `${unit.name} unleashes ${ab.name}!`);
    for (const v of victims) {
      const prev = damagePreview(state, unit, v, { power: ab.power });
      const died = applyDamage(state, unit, v, prev.dmg, ab.name);
      events.push({ type: 'hit', attacker: unit, defender: v, dmg: prev.dmg, ability: true });
      if (died) events.push({ type: 'death', attacker: unit, defender: v, dmg: 0, ability: true });
    }
  } else if (ab.kind === 'shot') {
    log(state, `${unit.name} looses ${ab.name} at ${target.name}.`);
    events.push(...resolveAttack(state, unit, target,
      { power: ab.power, ignoreCover: true, counter: false }));
  } else if (ab.kind === 'aoe-tile') {
    log(state, `${unit.name} casts ${ab.name}!`);
    const victims = foesOf(state, unit)
      .filter((f) => manhattan(target.x, target.y, f.x, f.y) <= 1);
    for (const v of victims) {
      const prev = damagePreview(state, unit, v, { power: ab.power });
      const died = applyDamage(state, unit, v, prev.dmg, ab.name);
      events.push({ type: 'hit', attacker: unit, defender: v, dmg: prev.dmg, ability: true });
      if (died) events.push({ type: 'death', attacker: unit, defender: v, dmg: 0, ability: true });
    }
    events.push({ type: 'blast', attacker: unit, defender: null, tile: { ...target }, dmg: 0 });
  } else if (ab.kind === 'heal') {
    const healed = Math.min(ab.power, target.maxHp - target.hp);
    target.hp += healed;
    state.stats.heals += healed;
    log(state, `${unit.name} mends ${target.name} for ${healed}.`);
    events.push({ type: 'heal', attacker: unit, defender: target, dmg: healed, ability: true });
  }
  return events;
}

// Who an ability can be aimed at right now (empty for aoe-self / dash).
export function abilityTargets(state, unit) {
  const ab = unit.ability;
  if (unit.cd > 0) return [];
  if (ab.kind === 'shot') {
    const { max } = reachFrom(state, unit, unit.x, unit.y, ab);
    return foesOf(state, unit).filter((f) => manhattan(unit.x, unit.y, f.x, f.y) <= max);
  }
  if (ab.kind === 'heal') {
    return alliesOf(state, unit).filter((a) =>
      a.hp < a.maxHp && manhattan(unit.x, unit.y, a.x, a.y) <= ab.range);
  }
  if (ab.kind === 'aoe-tile') return tilesInReach(state, unit, unit.x, unit.y, ab);
  return [];
}

export function abilityReady(state, unit) {
  if (unit.cd > 0) return false;
  const ab = unit.ability;
  if (ab.kind === 'aoe-self') {
    return foesOf(state, unit).some((f) => manhattan(unit.x, unit.y, f.x, f.y) === 1);
  }
  if (ab.kind === 'dash') return reachable(state, unit, ab.power).size > 1;
  return abilityTargets(state, unit).length > 0;
}

// 'won' when no foes stand, 'lost' when no heroes do, else null.
export function battleResult(state) {
  if (alive(state, 'enemy').length === 0) return 'won';
  if (alive(state, 'player').length === 0) return 'lost';
  return null;
}

// Advance to the next living unit; wraps into a new round when the queue ends.
// Cooldowns tick at the start of a unit's own activation. Returns the unit,
// or null when the battle is decided.
export function advanceTurn(state) {
  if (battleResult(state)) return null;
  for (let guard = 0; guard < 500; guard++) {
    state.turnPos++;
    if (state.turnPos >= state.queue.length) {
      state.round++;
      state.queue = initiativeOrder(state);
      state.turnPos = 0;
      log(state, `— Round ${state.round} —`);
    }
    const unit = state.units.find((u) => u.id === state.queue[state.turnPos]);
    if (!unit || !unit.alive) continue;
    unit.moved = false;
    unit.acted = false;
    if (unit.cd > 0) unit.cd--;
    return unit;
  }
  return null;
}

// Prepare the first activation of a battle (same resets advanceTurn applies).
export function beginBattle(state) {
  const unit = state.units.find((u) => u.id === state.queue[0]);
  if (unit) { unit.moved = false; unit.acted = false; }
  return unit;
}
