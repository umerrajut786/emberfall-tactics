// Enemy AI: a greedy one-ply planner. For every tile the unit can reach it
// scores the best attack (or ability) available from there — damage dealt,
// kills, focus on wounded heroes, good ground — minus the counterattack it
// would eat. With no attack in reach it advances on the nearest hero and
// prefers cover. Pure: returns a plan, main.js animates it.

import {
  reachable, targetsFrom, damagePreview, terrainAt, manhattan,
  foesOf, abilityReady, reachFrom,
} from './rules.js';

function attackScore(state, unit, from, target, power, ignoreCover = false) {
  // Preview as if standing on `from` (hill bonus) without mutating the unit.
  const ghost = { ...unit, x: from.x, y: from.y };
  const prev = damagePreview(state, ghost, target, { power, ignoreCover });
  let score = prev.dmg * (prev.hit / 100) * 10;
  if (prev.lethal) score += 120;                       // finish them
  score += (1 - target.hp / target.maxHp) * 25;        // focus the wounded
  if (target.cls === 'cleric' || target.cls === 'mage') score += 12; // hunt soft targets
  score += terrainAt(state, from.x, from.y).def * 6;   // end on good ground
  // Price in the counterattack when the target would survive in reach.
  if (!prev.lethal) {
    const { min, max } = reachFrom(state, target, target.x, target.y);
    const d = manhattan(target.x, target.y, from.x, from.y);
    if (d >= min && d <= max) {
      const counter = damagePreview(state, target, ghost,
        { power: Math.ceil(target.dmg / 2) });
      score -= counter.dmg * 4;
      if (counter.dmg >= unit.hp) score -= 90;         // don't suicide
    }
  }
  return score;
}

export function planEnemyTurn(state, unit) {
  const tiles = [...reachable(state, unit).values()];
  const heroes = foesOf(state, unit);
  let best = null;

  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  for (const tile of tiles) {
    // Basic attacks from this tile.
    for (const target of targetsFrom(state, unit, tile.x, tile.y)) {
      consider({
        score: attackScore(state, unit, tile, target, unit.dmg) - tile.cost,
        path: tile.path, dest: tile, action: 'attack', target,
      });
    }
    // Abilities, when off cooldown.
    if (unit.cd === 0) {
      const ab = unit.ability;
      if (ab.kind === 'aoe-self') {
        const victims = heroes.filter((h) => manhattan(tile.x, tile.y, h.x, h.y) === 1);
        if (victims.length >= 2 || (victims.length === 1 && victims[0].hp <= ab.power)) {
          const score = victims.reduce(
            (s, v) => s + attackScore(state, unit, tile, v, ab.power), 0) + 15;
          consider({ score, path: tile.path, dest: tile, action: 'ability', target: null });
        }
      } else if (ab.kind === 'shot') {
        const { max } = reachFrom(state, unit, tile.x, tile.y, ab);
        for (const target of heroes) {
          if (manhattan(tile.x, tile.y, target.x, target.y) <= max) {
            consider({
              score: attackScore(state, unit, tile, target, ab.power, true) + 8 - tile.cost,
              path: tile.path, dest: tile, action: 'ability', target,
            });
          }
        }
      } else if (ab.kind === 'aoe-tile') {
        const { max } = reachFrom(state, unit, tile.x, tile.y, ab);
        for (const hero of heroes) {
          if (manhattan(tile.x, tile.y, hero.x, hero.y) > max) continue;
          const victims = heroes.filter(
            (h) => manhattan(hero.x, hero.y, h.x, h.y) <= 1);
          const score = victims.reduce(
            (s, v) => s + attackScore(state, unit, tile, v, ab.power), 0) + 10;
          consider({
            score, path: tile.path, dest: tile, action: 'ability',
            target: { x: hero.x, y: hero.y },
          });
        }
      }
    }
  }
  if (best && best.score > 0) return best;

  // No worthwhile attack: advance toward the nearest hero, favouring cover
  // and stopping at a range the unit can strike from next activation.
  let advance = null;
  for (const tile of tiles) {
    const nearest = Math.min(...heroes.map((h) => manhattan(tile.x, tile.y, h.x, h.y)));
    const ideal = Math.max(unit.minRange, Math.min(unit.range, nearest));
    let score = -Math.abs(nearest - ideal) * 14 - nearest * 2
      + terrainAt(state, tile.x, tile.y).def * 7
      + terrainAt(state, tile.x, tile.y).atk * 4
      - tile.cost * 0.5;
    if (tile.x === unit.x && tile.y === unit.y) score -= 6; // don't idle
    if (!advance || score > advance.score) {
      advance = { score, path: tile.path, dest: tile, action: 'wait', target: null };
    }
  }
  return advance ?? { score: 0, path: [{ x: unit.x, y: unit.y }], dest: unit, action: 'wait', target: null };
}

// Exported for tests / debugging: is the ability worth pressing right now?
export { abilityReady };
