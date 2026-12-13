// data.js — the hand-built arena and every unit table. One map, three heights,
// a flooded channel with one bridge, and the boss on the highest platform.
export const GRID_W = 9;
export const GRID_H = 9;

// Height per tile, rows back (y=0, boss platform) to front (y=8, party start).
export const HEIGHT = [
  [2, 2, 2, 2, 2, 2, 2, 2, 2],
  [2, 2, 2, 2, 2, 2, 2, 2, 2],
  [1, 2, 2, 2, 2, 2, 2, 2, 1],
  [1, 1, 1, 2, 2, 2, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 1, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
];

// The flood channel: entering costs +1 movement, standing in it hurts.
export const WATER = new Set(['0,5', '1,5', '2,5', '3,5', '5,5', '6,5', '7,5', '8,5']);
export const FLOOD_DAMAGE = 3;

export const RULES = {
  highGroundPerLevel: 0.15, // +15% damage per level above the target
  lowGroundPerLevel: 0.10, // -10% damage per level below the target
  sideBonus: 0.15, // attacking a flank
  backBonus: 0.30, // attacking from behind
  climbCostPerLevel: 1, // extra movement to climb one level
  waterCost: 1, // extra movement to enter flood water
  critChance: 0.10,
  critMult: 1.5,
  enrageTick: 55, // after this the boss hits harder: no stalling
  enrageAtk: 5,
  bossAoeDamage: 18,
};

export const JOBS = {
  knight: {
    job: 'knight', title: 'Knight', name: 'Bram', hp: 44, move: 4, atk: 11, range: 1, minRange: 1, speed: 10,
    ability: 'Shield Slam', abilityPower: 16, abilityRange: 1,
    abilityText: '16 dmg + delays the target\'s next turn',
    color: '#3f7fd6', accent: '#d64541',
  },
  archer: {
    job: 'archer', title: 'Archer', name: 'Sella', hp: 27, move: 4, atk: 9, range: 4, minRange: 2, speed: 12,
    ability: 'Piercing Volley', abilityPower: 9, abilityRange: 4,
    abilityText: '9 dmg, splashes neighbours for 5',
    color: '#39b06a', accent: '#f2c14e',
  },
  mage: {
    job: 'mage', title: 'Mage', name: 'Orin', hp: 25, move: 3, atk: 12, range: 3, minRange: 1, speed: 9,
    ability: 'Ember Nova', abilityPower: 10, abilityRange: 3,
    abilityText: '10 dmg to a 3x3 area',
    color: '#8b5fd6', accent: '#ff8a3d',
  },
  cleric: {
    job: 'cleric', title: 'Cleric', name: 'Mira', hp: 29, move: 4, atk: 7, range: 2, minRange: 1, speed: 11,
    ability: 'Mend', abilityPower: 14, abilityRange: 3,
    abilityText: 'heal an ally for 14',
    color: '#e8e3d3', accent: '#e9b949',
  },
};

export const ENEMIES = {
  boss: {
    job: 'boss', title: 'Bell Warden', name: 'The Bell Warden', hp: 365, move: 3, atk: 17, range: 1, minRange: 1, speed: 7,
    ability: 'Tolling Doom', abilityPower: RULES.bossAoeDamage, abilityRange: 99,
    abilityText: 'telegraphs a 3x3 blast that lands next turn',
    color: '#8a6a3b', accent: '#ffd166',
  },
  husk: {
    job: 'husk', title: 'Stair Husk', name: 'Stair Husk', hp: 42, move: 4, atk: 11, range: 1, minRange: 1, speed: 8,
    ability: 'Rusty Chop', abilityPower: 9, abilityRange: 1, abilityText: '',
    color: '#b0563a', accent: '#5c3a2e',
  },
  acolyte: {
    job: 'acolyte', title: 'Drowned Acolyte', name: 'Drowned Acolyte', hp: 28, move: 3, atk: 9, range: 3, minRange: 1, speed: 9,
    ability: 'Flood Bolt', abilityPower: 9, abilityRange: 3, abilityText: '',
    color: '#2e8b8b', accent: '#bfe8e2',
  },
};

export const PARTY_SPAWN = [
  { job: 'knight', x: 3, y: 8 },
  { job: 'archer', x: 2, y: 8 },
  { job: 'mage', x: 6, y: 8 },
  { job: 'cleric', x: 5, y: 8 },
];

export const ENEMY_SPAWN = [
  { job: 'boss', x: 4, y: 0 },
  { job: 'husk', x: 2, y: 2 },
  { job: 'husk', x: 6, y: 2 },
  { job: 'acolyte', x: 1, y: 1 },
];

export const FACING_VEC = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
