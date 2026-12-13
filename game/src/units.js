// Classes and the two rosters. Five Emberline wardens against seven of the
// Ashen Company: fewer, but each warden carries a trick the company lacks.

export const CLASSES = {
  knight: {
    title: 'Knight Captain', glyph: 'K', weapon: 'Emberbrand Sword',
    hp: 38, move: 5, atk: 13, def: 7, spd: 7, crit: 10, range: [1, 1],
    ability: 'Bulwark — takes 2 less damage from counterattacks.',
    cloak: '#2e5fa3', trim: '#f2c14e', skin: '#e8b48c', hair: '#5a3a22',
  },
  archer: {
    title: 'Longbow Archer', glyph: 'A', weapon: 'Yew Longbow',
    hp: 24, move: 5, atk: 13, def: 3, spd: 10, crit: 15, range: [2, 3],
    ability: 'Deadeye — +10% hit from hills and pinewood.',
    cloak: '#3f7d4e', trim: '#d8e6b0', skin: '#d99e6f', hair: '#2c2118',
  },
  mage: {
    title: 'Pyre Mage', glyph: 'M', weapon: 'Cinder Staff',
    hp: 22, move: 5, atk: 15, def: 2, spd: 8, crit: 10, range: [1, 2], magic: true, aoe: true,
    ability: 'Ember Nova — splash hits foes beside the target for half.',
    cloak: '#7a3b8f', trim: '#ffb347', skin: '#efc39a', hair: '#e8e2d4',
  },
  cleric: {
    title: 'Dawn Cleric', glyph: 'C', weapon: 'Sun Mace',
    hp: 25, move: 5, atk: 9, def: 4, spd: 9, crit: 5, range: [1, 2], magic: true, heal: 14,
    ability: 'Mend — restore 14 HP to an ally within 2 tiles.',
    cloak: '#e6ddc8', trim: '#d99a2b', skin: '#c98a5e', hair: '#1f1a16',
  },
  scout: {
    title: 'Ford Scout', glyph: 'S', weapon: 'Twin Fangs',
    hp: 26, move: 7, atk: 12, def: 3, spd: 13, crit: 30, range: [1, 1],
    ability: 'Fleetfoot — 7 move and a 30% crit chance.',
    cloak: '#b85c38', trim: '#ffe3b3', skin: '#a96b42', hair: '#14100c',
  },
  brute: {
    title: 'Ashen Brute', glyph: 'B', weapon: 'Notched Axe',
    hp: 30, move: 4, atk: 13, def: 4, spd: 5, crit: 5, range: [1, 1],
    ability: 'Heavy swings, slow feet.',
    cloak: '#8a4038', trim: '#c9a227', skin: '#c98a5e', hair: '#241a12',
  },
  raider: {
    title: 'Ashen Raider', glyph: 'R', weapon: 'Hooked Blade',
    hp: 25, move: 5, atk: 10, def: 3, spd: 11, crit: 15, range: [1, 1],
    ability: 'Fast, and fond of wounded prey.',
    cloak: '#6e5546', trim: '#d96f4e', skin: '#d99e6f', hair: '#0f0d0b',
  },
  hexer: {
    title: 'Ashen Hexer', glyph: 'H', weapon: 'Grave Censer',
    hp: 21, move: 5, atk: 13, def: 2, spd: 8, crit: 10, range: [1, 2], magic: true, aoe: true,
    ability: 'Grave Nova — splash hits foes beside the target for half.',
    cloak: '#3c3550', trim: '#9fe8c9', skin: '#e3d3b8', hair: '#cfd4da',
  },
  warden: {
    title: 'Gate Warden', glyph: 'W', weapon: 'Tower Maul',
    hp: 34, move: 3, atk: 14, def: 6, spd: 4, crit: 5, range: [1, 1],
    ability: 'Will not leave the gate. +3 DEF on fort tiles.',
    cloak: '#44444f', trim: '#e04e39', skin: '#b57a4e', hair: '#3a3a3a',
  },
  crossbow: {
    title: 'Ashen Crossbow', glyph: 'X', weapon: 'Winch Crossbow',
    hp: 23, move: 5, atk: 11, def: 3, spd: 9, crit: 10, range: [2, 3],
    ability: 'Shoots over the river from the east bank.',
    cloak: '#5d4a2f', trim: '#e8dcc0', skin: '#e8b48c', hair: '#4a2f1d',
  },
};

let nextId = 1;

function makeUnit(name, short, cls, side, x, y, extra = {}) {
  const c = CLASSES[cls];
  return {
    id: nextId++,
    name, short, cls, side, x, y,
    px: x, py: y, // float tile position, for movement animation
    hp: c.hp, maxHp: c.hp,
    move: c.move, atk: c.atk, def: c.def, spd: c.spd, crit: c.crit,
    range: c.range, magic: !!c.magic, aoe: !!c.aoe, heal: c.heal || 0,
    done: false, alive: true,
    dmgDealt: 0, kills: 0, healsDone: 0,
    boss: !!extra.boss, captain: !!extra.captain, holdsPost: !!extra.holdsPost,
  };
}

// Fresh rosters in deployment order. Ids restart each battle so replays and
// screenshot states line up exactly.
export function makeRoster() {
  nextId = 1;
  return [
    makeUnit('Sera Vane', 'Sera', 'knight', 'player', 2, 4, { captain: true }),
    makeUnit('Lio Fen', 'Lio', 'archer', 'player', 1, 3),
    makeUnit('Odile Pyre', 'Odile', 'mage', 'player', 1, 5),
    makeUnit('Brother Ansel', 'Ansel', 'cleric', 'player', 0, 4),
    makeUnit('Rook', 'Rook', 'scout', 'player', 3, 4),
    makeUnit('Karg', 'Karg', 'brute', 'enemy', 8, 5),
    makeUnit('Vessa', 'Vessa', 'raider', 'enemy', 7, 4),
    makeUnit('Dain', 'Dain', 'crossbow', 'enemy', 8, 3),
    makeUnit('Mother Vex', 'Vex', 'hexer', 'enemy', 10, 0),
    makeUnit('Ghor', 'Ghor', 'warden', 'enemy', 9, 1, { boss: true, holdsPost: true }),
    makeUnit('Pell', 'Pell', 'raider', 'enemy', 8, 6),
    makeUnit('Mord', 'Mord', 'brute', 'enemy', 10, 4),
  ];
}
