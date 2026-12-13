// Emberfall Tactics — static game data: board geometry, terrain, classes and maps.
// Pure data only; every rule that reads it lives in rules.js.

export const COLS = 12;
export const ROWS = 9;

// Isometric tile geometry in the 1280x800 virtual stage (render.js scales to fit).
export const TILE_W = 88;
export const TILE_H = 44;
export const BOARD_OX = 404; // screen x of tile (0,0) centre
export const BOARD_OY = 168; // screen y of tile (0,0) centre

// Terrain keyed by the map character. cost = movement points to enter (Infinity =
// impassable), def = damage soaked by a defender standing here, atk = damage bonus
// for an attacker standing here, rangeBonus extends ranged attacks from here.
export const TERRAIN = {
  '.': { name: 'Emberplain', cost: 1, def: 0, atk: 0, rangeBonus: 0, height: 0 },
  'F': { name: 'Cinderwood', cost: 2, def: 2, atk: 0, rangeBonus: 0, height: 0 },
  'H': { name: 'Ashen Hill', cost: 2, def: 1, atk: 2, rangeBonus: 1, height: 14 },
  'W': { name: 'River Silt', cost: Infinity, def: 0, atk: 0, rangeBonus: 0, height: -8 },
  'R': { name: 'Old Ruins', cost: 1, def: 1, atk: 0, rangeBonus: 0, height: 4 },
  '=': { name: 'Stone Bridge', cost: 1, def: 0, atk: 0, rangeBonus: 0, height: 2 },
};

// The five hero classes. ability.kind drives targeting in rules.js / main.js:
// 'aoe-self' (hit every adjacent foe), 'shot' (single foe, longer reach),
// 'dash' (extra move, then still attack), 'aoe-tile' (blast a tile), 'heal'.
export const CLASSES = {
  blade: {
    title: 'Blade', glyph: 'B', hp: 32, move: 4, range: 1, minRange: 1, dmg: 10,
    def: 2, speed: 6, color: '#e4572e', dark: '#8f2f14', accent: '#ffd166',
    weapon: 'sword', blurb: 'Front-line duellist. Shrugs off blows.',
    ability: { name: 'Whirlwind', kind: 'aoe-self', cd: 3, power: 7, range: 1,
      desc: 'Strike every adjacent enemy for 7.' },
  },
  archer: {
    title: 'Archer', glyph: 'A', hp: 22, move: 4, range: 3, minRange: 2, dmg: 8,
    def: 0, speed: 8, color: '#2a9d5c', dark: '#14532d', accent: '#d9f99d',
    weapon: 'bow', blurb: 'Long reach, deadliest from a hill.',
    ability: { name: 'Piercing Arrow', kind: 'shot', cd: 3, power: 11, range: 4,
      desc: 'Range 4 shot for 11, ignores cover.' },
  },
  lancer: {
    title: 'Lancer', glyph: 'L', hp: 27, move: 5, range: 1, minRange: 1, dmg: 9,
    def: 1, speed: 7, color: '#3b82c4', dark: '#1e3a5f', accent: '#bae6fd',
    weapon: 'spear', blurb: 'Fastest feet on the field.',
    ability: { name: 'Ember Dash', kind: 'dash', cd: 2, power: 3, range: 0,
      desc: 'Dash up to 3 extra tiles, then attack.' },
  },
  mage: {
    title: 'Mage', glyph: 'M', hp: 20, move: 3, range: 3, minRange: 1, dmg: 9,
    def: 0, speed: 5, color: '#8b5cf6', dark: '#4c1d95', accent: '#f0abfc',
    weapon: 'staff', blurb: 'Fragile, and the sky answers her.',
    ability: { name: 'Fireball', kind: 'aoe-tile', cd: 3, power: 8, range: 3,
      desc: 'Blast a tile and its neighbours for 8.' },
  },
  cleric: {
    title: 'Cleric', glyph: 'C', hp: 24, move: 4, range: 2, minRange: 1, dmg: 6,
    def: 1, speed: 4, color: '#e8b93c', dark: '#92600a', accent: '#fff7d6',
    weapon: 'mace', blurb: 'Keeps the squad standing.',
    ability: { name: 'Mend', kind: 'heal', cd: 2, power: 12, range: 3,
      desc: 'Restore 12 HP to an ally in range 3.' },
  },
};

// Enemy kinds reuse the class stat shape so rules treat both sides alike.
export const ENEMY_KINDS = {
  husk: {
    title: 'Ash Husk', glyph: 'h', hp: 18, move: 4, range: 1, minRange: 1, dmg: 7,
    def: 0, speed: 5, color: '#6b7280', dark: '#1f2430', accent: '#f87171',
    weapon: 'claw', blurb: 'A burnt thing that still walks.',
    ability: { name: 'Rake', kind: 'aoe-self', cd: 4, power: 5, range: 1, desc: '' },
  },
  stinger: {
    title: 'Stinger', glyph: 's', hp: 16, move: 4, range: 3, minRange: 2, dmg: 7,
    def: 0, speed: 8, color: '#7c5c2e', dark: '#3a2a10', accent: '#fbbf24',
    weapon: 'bow', blurb: 'Looses ash-tipped shafts.',
    ability: { name: 'Volley', kind: 'shot', cd: 4, power: 9, range: 4, desc: '' },
  },
  brute: {
    title: 'Cinder Brute', glyph: 'B', hp: 38, move: 3, range: 1, minRange: 1, dmg: 11,
    def: 2, speed: 3, color: '#991b1b', dark: '#450a0a', accent: '#fb923c',
    weapon: 'maul', blurb: 'Slow, vast, and very angry.',
    ability: { name: 'Slam', kind: 'aoe-self', cd: 3, power: 8, range: 1, desc: '' },
  },
  hexer: {
    title: 'Hexer', glyph: 'x', hp: 18, move: 3, range: 3, minRange: 1, dmg: 8,
    def: 0, speed: 6, color: '#581c87', dark: '#2e1065', accent: '#e879f9',
    weapon: 'staff', blurb: 'Whispers the fire awake.',
    ability: { name: 'Hexblast', kind: 'aoe-tile', cd: 3, power: 7, range: 3, desc: '' },
  },
  captain: {
    title: 'Ash Captain', glyph: 'K', hp: 34, move: 4, range: 1, minRange: 1, dmg: 10,
    def: 2, speed: 7, color: '#111827', dark: '#030712', accent: '#ef4444',
    weapon: 'sword', blurb: 'Once a knight of Emberford.',
    ability: { name: 'Whirlwind', kind: 'aoe-self', cd: 3, power: 7, range: 1, desc: '' },
  },
};

// Two hand-built maps. Rows are north-to-south; heroes deploy west, foes east.
export const MAPS = [
  {
    name: 'Map 1 — The Ford of Embers',
    objective: 'Defeat the ash host holding the ford.',
    seed: 1207,
    rows: [
      '..FF...WW..F',
      '.F....HWW.F.',
      '....F..WW...',
      '..H....==.R.',
      '.F...F.==..H',
      '....R..WW.F.',
      '..F....WW...',
      '.H..F.HWW.R.',
      '...F...WW..F',
    ],
    heroes: [
      { cls: 'blade', name: 'Kael', x: 1, y: 4 },
      { cls: 'archer', name: 'Sera', x: 0, y: 2 },
      { cls: 'lancer', name: 'Dain', x: 1, y: 6 },
      { cls: 'mage', name: 'Wren', x: 0, y: 5 },
      { cls: 'cleric', name: 'Mira', x: 0, y: 3 },
    ],
    foes: [
      { kind: 'husk', name: 'Husk', x: 9, y: 2 },
      { kind: 'husk', name: 'Husk', x: 9, y: 6 },
      { kind: 'husk', name: 'Husk', x: 10, y: 4 },
      { kind: 'stinger', name: 'Stinger', x: 11, y: 1 },
      { kind: 'stinger', name: 'Stinger', x: 11, y: 7 },
      { kind: 'hexer', name: 'Hexer', x: 10, y: 3 },
      { kind: 'captain', name: 'Ash Captain', x: 10, y: 5 },
    ],
  },
  {
    name: 'Map 2 — Ruins of the Ninth Bell',
    objective: 'Break the brute and its court. End the ash.',
    seed: 9041,
    rows: [
      '.F..R...FF..',
      '..H..WW...H.',
      '.F...WW.R...',
      '...F.==..F..',
      'R....==...R.',
      '..H..WW.F...',
      '.F.R.WW..H..',
      '....HWW..F..',
      '..F...R...F.',
    ],
    heroes: [
      { cls: 'blade', name: 'Kael', x: 1, y: 4 },
      { cls: 'archer', name: 'Sera', x: 0, y: 2 },
      { cls: 'lancer', name: 'Dain', x: 1, y: 6 },
      { cls: 'mage', name: 'Wren', x: 0, y: 5 },
      { cls: 'cleric', name: 'Mira', x: 0, y: 3 },
    ],
    foes: [
      { kind: 'husk', name: 'Husk', x: 8, y: 3 },
      { kind: 'husk', name: 'Husk', x: 8, y: 5 },
      { kind: 'husk', name: 'Husk', x: 9, y: 1 },
      { kind: 'stinger', name: 'Stinger', x: 11, y: 2 },
      { kind: 'stinger', name: 'Stinger', x: 11, y: 6 },
      { kind: 'hexer', name: 'Hexer', x: 10, y: 3 },
      { kind: 'captain', name: 'Ash Captain', x: 9, y: 7 },
      { kind: 'brute', name: 'Cinder Brute', x: 10, y: 4 },
    ],
  },
];

export const DIFFICULTIES = {
  story: { label: 'Story', foeHp: 0.8, foeDmg: -2, blurb: 'A gentler ash.' },
  normal: { label: 'Normal', foeHp: 1, foeDmg: 0, blurb: 'The intended fight.' },
  hard: { label: 'Hard', foeHp: 1.2, foeDmg: 2, blurb: 'The ash bites back.' },
};
