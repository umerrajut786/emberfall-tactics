// Headless tests for Emberfall Tactics rules + AI. Run: node tests/rules.test.mjs
import assert from 'node:assert/strict';
import { createBattle, currentUnit, upcoming } from '../game/src/state.js';
import {
  reachable, targetsFrom, damagePreview, resolveAttack, resolveAbility,
  abilityReady, battleResult, advanceTurn, beginBattle, key, terrainAt,
} from '../game/src/rules.js';
import { planEnemyTurn } from '../game/src/ai.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
const byName = (s, name, nth = 0) => s.units.filter((u) => u.name === name)[nth];

check('battle setup: 5 heroes, 7 foes, heroes act first on speed tie', () => {
  const s = createBattle(0, 'normal');
  assert.equal(s.units.filter((u) => u.team === 'player').length, 5);
  assert.equal(s.units.filter((u) => u.team === 'enemy').length, 7);
  beginBattle(s);
  assert.equal(currentUnit(s).name, 'Sera'); // speed 8, hero wins the tie
  assert.ok(upcoming(s, 9).length >= 9);
});

check('movement BFS: terrain costs, water impassable, bridge crossable', () => {
  const s = createBattle(0, 'normal');
  const kael = byName(s, 'Kael'); // starts in forest at (1,4), move 4
  const reach = reachable(s, kael);
  assert.ok(reach.size > 10, 'has real choices');
  for (const node of reach.values()) {
    assert.notEqual(s.rows[node.y][node.x], 'W', 'never enters water');
    assert.ok(node.cost <= kael.move);
    assert.equal(node.path[0].x, kael.x);
  }
  // A lancer beside the river can cross only via the bridge row.
  const dain = byName(s, 'Dain');
  dain.x = 5; dain.y = 3;
  const cross = reachable(s, dain, 5);
  assert.ok(cross.has(key(7, 3)), 'bridge tile reachable');
  assert.ok(!cross.has(key(7, 2)), 'water tile not reachable');
  // Forest costs 2: from (0,4) the forest at (1,4) is entered for 2, not 1.
  const mira = byName(s, 'Mira');
  mira.x = 0; mira.y = 4;
  kael.x = 3; kael.y = 4; // vacate the forest
  assert.equal(reachable(s, mira).get(key(1, 4)).cost, 2);
});

check('occupied tiles block movement', () => {
  const s = createBattle(0, 'normal');
  const kael = byName(s, 'Kael');
  const reach = reachable(s, kael, 9);
  for (const u of s.units) {
    if (u.id !== kael.id) assert.ok(!reach.has(key(u.x, u.y)), `${u.name} tile blocked`);
  }
});

check('damage preview: hill bonus, forest cover, armour, lethal flag', () => {
  const s = createBattle(0, 'normal');
  const sera = byName(s, 'Sera');
  const husk = byName(s, 'Husk');
  sera.x = 6; sera.y = 1; // hill: +2 atk
  husk.x = 9; husk.y = 2; // plain
  assert.equal(terrainAt(s, 6, 1).atk, 2);
  assert.equal(damagePreview(s, sera, husk).dmg, sera.dmg + 2);
  husk.x = 10; husk.y = 5; // forest: +2 cover
  assert.equal(s.rows[5][10], 'F');
  const covered = damagePreview(s, sera, husk);
  assert.equal(covered.dmg, sera.dmg + 2 - 2);
  assert.ok(covered.hit < 92, 'cover lowers hit chance');
  husk.hp = 3;
  assert.ok(damagePreview(s, sera, husk).lethal);
});

check('ranged reach: archer min range and hill range bonus', () => {
  const s = createBattle(0, 'normal');
  const sera = byName(s, 'Sera');
  const husk = byName(s, 'Husk');
  sera.x = 5; sera.y = 4;
  husk.x = 6; husk.y = 4; // adjacent: inside min range 2
  assert.ok(!targetsFrom(s, sera, sera.x, sera.y).includes(husk));
  husk.x = 8; husk.y = 4; // bridge tile, distance 3
  assert.ok(targetsFrom(s, sera, sera.x, sera.y).includes(husk));
  sera.x = 6; sera.y = 1; // hill extends range 3 -> 4
  husk.x = 9; husk.y = 2; // distance 4
  assert.ok(targetsFrom(s, sera, sera.x, sera.y).includes(husk));
});

check('attack resolution damages, counters, and can kill', () => {
  const s = createBattle(0, 'normal');
  const kael = byName(s, 'Kael');
  const husk = byName(s, 'Husk');
  kael.x = 5; kael.y = 4;
  husk.x = 6; husk.y = 4;
  // Run seeded strikes until one lands; assert bookkeeping each time.
  let landed = false;
  for (let i = 0; i < 30 && husk.alive; i++) {
    const hpBefore = husk.hp, kaelBefore = kael.hp;
    const events = resolveAttack(s, kael, husk);
    assert.ok(events.length >= 1);
    if (events[0].type !== 'miss') {
      landed = true;
      assert.ok(husk.hp < hpBefore);
    }
    if (husk.alive && events.some((e) => e.counter && e.type !== 'miss')) {
      assert.ok(kael.hp < kaelBefore, 'counterattack hurts');
    }
    kael.hp = kael.maxHp; // keep the duel going
  }
  assert.ok(landed, 'at least one hit landed');
  assert.ok(!husk.alive || husk.hp < husk.maxHp);
  assert.ok(s.stats.dealt > 0);
});

check('abilities: whirlwind, fireball, mend, cooldowns', () => {
  const s = createBattle(0, 'normal');
  const kael = byName(s, 'Kael');
  const [h1, h2] = [byName(s, 'Husk', 0), byName(s, 'Husk', 1)];
  kael.x = 5; kael.y = 4; h1.x = 6; h1.y = 4; h2.x = 5; h2.y = 5;
  assert.ok(abilityReady(s, kael));
  const events = resolveAbility(s, kael, null);
  assert.equal(events.filter((e) => e.type === 'hit').length, 2);
  assert.ok(h1.hp < h1.maxHp && h2.hp < h2.maxHp);
  assert.equal(kael.cd, kael.ability.cd);
  assert.ok(!abilityReady(s, kael), 'on cooldown');

  const wren = byName(s, 'Wren');
  wren.x = 4; wren.y = 4;
  const blast = resolveAbility(s, wren, { x: 6, y: 4 });
  assert.ok(blast.some((e) => e.type === 'blast'));

  const mira = byName(s, 'Mira');
  kael.hp = 10;
  mira.x = 4; mira.y = 3;
  resolveAbility(s, mira, kael);
  assert.equal(kael.hp, 22);
  assert.ok(s.stats.heals >= 12);
});

check('turn flow: advance wraps rounds, ticks cooldowns, skips the dead', () => {
  const s = createBattle(0, 'normal');
  beginBattle(s);
  const sera = byName(s, 'Sera');
  sera.cd = 2;
  byName(s, 'Husk').alive = false;
  let sawSeraAgain = false;
  for (let i = 0; i < 40; i++) {
    const u = advanceTurn(s);
    assert.ok(u && u.alive);
    if (u === sera && s.round >= 2) { sawSeraAgain = true; break; }
  }
  assert.ok(sawSeraAgain && s.round >= 2);
  assert.equal(sera.cd, 1, 'cooldown ticked once at her activation');
});

check('win and lose detection', () => {
  const s = createBattle(0, 'normal');
  assert.equal(battleResult(s), null);
  for (const u of s.units.filter((u) => u.team === 'enemy')) u.alive = false;
  assert.equal(battleResult(s), 'won');
  const s2 = createBattle(0, 'normal');
  for (const u of s2.units.filter((u) => u.team === 'player')) u.alive = false;
  assert.equal(battleResult(s2), 'lost');
});

check('AI plans an attack when a hero is in reach, else advances', () => {
  const s = createBattle(0, 'normal');
  const captain = byName(s, 'Ash Captain');
  const kael = byName(s, 'Kael');
  captain.x = 6; captain.y = 4;
  kael.x = 5; kael.y = 4;
  const plan = planEnemyTurn(s, captain);
  assert.ok(['attack', 'ability'].includes(plan.action));
  assert.ok(plan.target === kael || plan.action === 'ability');

  const s2 = createBattle(0, 'normal');
  const husk = byName(s2, 'Husk'); // far east, heroes far west
  const before = Math.min(...s2.units.filter((u) => u.team === 'player')
    .map((h) => Math.abs(h.x - husk.x) + Math.abs(h.y - husk.y)));
  const advance = planEnemyTurn(s2, husk);
  const after = Math.min(...s2.units.filter((u) => u.team === 'player')
    .map((h) => Math.abs(h.x - advance.dest.x) + Math.abs(h.y - advance.dest.y)));
  assert.ok(after < before, `AI closes distance (${before} -> ${after})`);
  assert.ok(advance.path.length > 1);
});

check('difficulty scales the ash host', () => {
  const story = createBattle(0, 'story');
  const hard = createBattle(0, 'hard');
  assert.ok(byName(hard, 'Ash Captain').hp > byName(story, 'Ash Captain').hp);
  assert.ok(byName(hard, 'Ash Captain').dmg > byName(story, 'Ash Captain').dmg);
});

// Full auto-played battles: both sides use the AI planner (heroes too), which
// exercises movement, abilities, counters, deaths and turn flow end to end.
function autoBattle(mapIndex, difficulty) {
  const s = createBattle(mapIndex, difficulty);
  beginBattle(s);
  let unit = currentUnit(s);
  let guard = 0;
  while (!battleResult(s) && guard++ < 600) {
    const plan = planEnemyTurn(s, unit);
    unit.x = plan.dest.x; unit.y = plan.dest.y;
    if (plan.action === 'attack' && plan.target?.alive) {
      resolveAttack(s, unit, plan.target);
    } else if (plan.action === 'ability') {
      resolveAbility(s, unit, plan.target);
    }
    if (battleResult(s)) break;
    unit = advanceTurn(s);
    assert.ok(unit, 'a next unit exists while the battle is undecided');
  }
  return { result: battleResult(s), rounds: s.round, stats: s.stats, guard };
}

for (const [map, diff] of [[0, 'normal'], [1, 'normal'], [0, 'story'], [1, 'hard']]) {
  check(`auto-battle map ${map + 1} (${diff}) reaches a result`, () => {
    const r = autoBattle(map, diff);
    console.log(`   -> ${r.result} in ${r.rounds} rounds, kills ${r.stats.kills}, heroes lost ${r.stats.lost}`);
    assert.ok(r.result === 'won' || r.result === 'lost');
    assert.ok(r.rounds <= 40, 'battle ends in reasonable time');
  });
}

console.log(`\nAll ${passed} tests passed.`);
