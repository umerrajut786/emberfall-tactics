// Game state construction. Pure and DOM-free: the same module builds a battle
// in the browser and in the Node test suite.

import { CLASSES, ENEMY_KINDS, DIFFICULTIES, MAPS } from './config.js';
import { makeRng } from './random.js';
import { initiativeOrder } from './rules.js';

let nextId = 1;

function makeUnit(spec, team, difficulty) {
  const base = team === 'player' ? CLASSES[spec.cls] : ENEMY_KINDS[spec.kind];
  const diff = DIFFICULTIES[difficulty] ?? DIFFICULTIES.normal;
  const hp = team === 'enemy' ? Math.max(1, Math.round(base.hp * diff.foeHp)) : base.hp;
  return {
    id: nextId++,
    name: spec.name,
    cls: team === 'player' ? spec.cls : spec.kind,
    title: base.title,
    glyph: base.glyph,
    team,
    x: spec.x, y: spec.y,
    hp, maxHp: hp,
    move: base.move, range: base.range, minRange: base.minRange,
    dmg: base.dmg + (team === 'enemy' ? diff.foeDmg : 0),
    def: base.def, speed: base.speed,
    color: base.color, dark: base.dark, accent: base.accent,
    weapon: base.weapon, blurb: base.blurb,
    ability: { ...base.ability },
    cd: 0, alive: true, moved: false, acted: false, face: team === 'player' ? 1 : -1,
    // Render-only animation offsets, kept on the unit so sprites stay simple.
    px: 0, py: 0, flash: 0, bobSeed: (spec.x * 7 + spec.y * 13) % 10,
  };
}

// A fresh battle on one map. `carry` optionally maps hero name -> hp fraction so
// survivors limp into map 2 instead of resetting (a small heal is applied).
export function createBattle(mapIndex = 0, difficulty = 'normal', carry = null) {
  const map = MAPS[mapIndex];
  const heroes = map.heroes.map((s) => makeUnit(s, 'player', difficulty));
  if (carry) {
    for (const h of heroes) {
      const frac = carry[h.name];
      if (frac === undefined) continue;
      h.hp = frac <= 0 ? Math.ceil(h.maxHp * 0.4)
        : Math.min(h.maxHp, Math.ceil(h.maxHp * Math.min(1, frac + 0.35)));
    }
  }
  const foes = map.foes.map((s) => makeUnit(s, 'enemy', difficulty));
  const state = {
    mapIndex, map, difficulty,
    rows: map.rows, seed: map.seed,
    units: [...heroes, ...foes],
    round: 1,
    queue: [],
    turnPos: 0,
    phase: 'play', // 'play' | 'won' | 'lost'
    rng: makeRng(map.seed * 31 + 17),
    log: [`${map.name}. ${map.objective}`],
    stats: { dealt: 0, taken: 0, kills: 0, lost: 0, heals: 0 },
  };
  state.queue = initiativeOrder(state);
  return state;
}

export function currentUnit(state) {
  const id = state.queue[state.turnPos];
  return state.units.find((u) => u.id === id && u.alive) ?? null;
}

// Upcoming activations, current first, wrapping into a fresh round's order so
// the turn panel always has a full list to show.
export function upcoming(state, count = 12) {
  const out = [];
  for (let i = state.turnPos; i < state.queue.length && out.length < count; i++) {
    const u = state.units.find((x) => x.id === state.queue[i]);
    if (u && u.alive) out.push(u);
  }
  if (out.length < count) {
    for (const id of initiativeOrder(state)) {
      if (out.length >= count) break;
      const u = state.units.find((x) => x.id === id);
      if (u && u.alive) out.push(u);
    }
  }
  return out;
}
